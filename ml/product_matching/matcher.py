"""Stage 3 & 4: Hybrid Product Matching Engine (RapidFuzz + TF-IDF + Rule-based Validation)."""

from dataclasses import dataclass
from typing import Optional, Sequence

from rapidfuzz import fuzz
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from ml.product_matching.attribute_extractor import ExtractedAttributes, extract_attributes
from ml.product_matching.normalizer import normalize_text


@dataclass
class MatchCandidate:
    product_id: int
    canonical_name: str
    brand: Optional[str] = None
    model: Optional[str] = None
    variant: Optional[str] = None
    attributes: Optional[dict] = None


@dataclass
class MatchResult:
    matched_product_id: Optional[int]
    confidence: float
    method: str
    is_match: bool
    rejection_reason: Optional[str] = None


class ProductMatcher:
    """Matches incoming retailer listings against canonical products without merging incompatible variants."""

    def __init__(self, accept_threshold: float = 0.78, ambiguous_threshold: float = 0.60) -> None:
        self.accept_threshold = accept_threshold
        self.ambiguous_threshold = ambiguous_threshold

    @staticmethod
    def check_variant_compatibility(
        incoming: ExtractedAttributes, candidate: ExtractedAttributes
    ) -> tuple[bool, Optional[str]]:
        """Stage 4: Reject incompatible variants (type, storage, RAM, tier, generation, pack size, brand)."""
        if (
            incoming.product_type != "general"
            and candidate.product_type != "general"
            and incoming.product_type != candidate.product_type
        ):
            return (
                False,
                f"Product type mismatch: {incoming.product_type} vs {candidate.product_type}",
            )

        if incoming.brand and candidate.brand and incoming.brand != candidate.brand:
            return False, f"Brand mismatch: {incoming.brand} vs {candidate.brand}"

        if incoming.storage_gb and candidate.storage_gb and incoming.storage_gb != candidate.storage_gb:
            return False, f"Storage mismatch: {incoming.storage_gb}GB vs {candidate.storage_gb}GB"

        if incoming.ram_gb and candidate.ram_gb and incoming.ram_gb != candidate.ram_gb:
            return False, f"RAM mismatch: {incoming.ram_gb}GB vs {candidate.ram_gb}GB"

        if incoming.pack_size and candidate.pack_size and incoming.pack_size != candidate.pack_size:
            return False, f"Pack/size mismatch: {incoming.pack_size} vs {candidate.pack_size}"

        if set(incoming.variant_tiers) != set(candidate.variant_tiers):
            return (
                False,
                f"Variant tier mismatch: {incoming.variant_tiers} vs {candidate.variant_tiers}",
            )

        if (
            incoming.connectivity
            and candidate.connectivity
            and incoming.connectivity != candidate.connectivity
        ):
            return False, f"Connectivity mismatch: {incoming.connectivity} vs {candidate.connectivity}"

        # Reject conflicting generation numbers/codes (e.g. S23 vs S24, iPhone 14 vs 15)
        if incoming.generation_tokens and candidate.generation_tokens:
            inc_set = set(incoming.generation_tokens)
            cand_set = set(candidate.generation_tokens)
            if inc_set != cand_set and not (inc_set & cand_set):
                return (
                    False,
                    f"Generation/series mismatch: {incoming.generation_tokens} vs {candidate.generation_tokens}",
                )
            # Also reject if primary numeric/series token differs even when sharing another token
            inc_nums = {t for t in inc_set if any(c.isdigit() for c in t)}
            cand_nums = {t for t in cand_set if any(c.isdigit() for c in t)}
            if inc_nums and cand_nums and inc_nums != cand_nums:
                return False, f"Model generation mismatch: {sorted(inc_nums)} vs {sorted(cand_nums)}"

        return True, None

    @staticmethod
    def _tfidf_similarities(query_text: str, candidate_texts: Sequence[str]) -> list[float]:
        if not candidate_texts:
            return []
        corpus = [query_text, *candidate_texts]
        vectorizer = TfidfVectorizer(ngram_range=(1, 2), analyzer="word")
        try:
            matrix = vectorizer.fit_transform(corpus)
        except ValueError:
            return [0.0] * len(candidate_texts)
        sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        return [float(s) for s in sims]

    def score_pair(
        self,
        incoming_attrs: ExtractedAttributes,
        candidate_attrs: ExtractedAttributes,
        tfidf_sim: float,
    ) -> tuple[float, Optional[str]]:
        compatible, reason = self.check_variant_compatibility(incoming_attrs, candidate_attrs)
        if not compatible:
            return 0.0, reason

        # Exact GTIN match after compatibility validation
        if incoming_attrs.gtin and candidate_attrs.gtin and incoming_attrs.gtin == candidate_attrs.gtin:
            return 1.0, None

        q_norm = normalize_text(incoming_attrs.normalized_title, remove_noise=True)
        c_norm = normalize_text(candidate_attrs.normalized_title, remove_noise=True)
        q_core = normalize_text(incoming_attrs.core_title or incoming_attrs.normalized_title, remove_noise=True)
        c_core = normalize_text(candidate_attrs.core_title or candidate_attrs.normalized_title, remove_noise=True)

        fuzz_sort = max(
            fuzz.token_sort_ratio(q_norm, c_norm) / 100.0,
            fuzz.token_sort_ratio(q_core, c_core) / 100.0,
        )
        fuzz_set = max(
            fuzz.token_set_ratio(q_norm, c_norm) / 100.0,
            fuzz.token_set_ratio(q_core, c_core) / 100.0,
        )
        fuzzy_score = 0.6 * fuzz_sort + 0.4 * fuzz_set

        # Rule-based attribute agreement bonus/penalty
        rule_points = 0.0
        rule_max = 0.0
        if incoming_attrs.brand and candidate_attrs.brand:
            rule_max += 1.0
            if incoming_attrs.brand == candidate_attrs.brand:
                rule_points += 1.0
        if incoming_attrs.storage_gb and candidate_attrs.storage_gb:
            rule_max += 1.0
            if incoming_attrs.storage_gb == candidate_attrs.storage_gb:
                rule_points += 1.0
        if incoming_attrs.ram_gb and candidate_attrs.ram_gb:
            rule_max += 0.75
            if incoming_attrs.ram_gb == candidate_attrs.ram_gb:
                rule_points += 0.75
        if incoming_attrs.color and candidate_attrs.color:
            rule_max += 0.5
            if incoming_attrs.color == candidate_attrs.color:
                rule_points += 0.5
        if incoming_attrs.generation_tokens and candidate_attrs.generation_tokens:
            rule_max += 1.0
            if set(incoming_attrs.generation_tokens) == set(candidate_attrs.generation_tokens):
                rule_points += 1.0

        rule_score = (rule_points / rule_max) if rule_max > 0 else fuzzy_score
        combined = 0.45 * fuzzy_score + 0.25 * tfidf_sim + 0.30 * rule_score

        # Penalize color difference when both specify different colors
        if incoming_attrs.color and candidate_attrs.color and incoming_attrs.color != candidate_attrs.color:
            combined *= 0.85

        return round(min(1.0, combined), 4), None

    def find_best_match(
        self,
        title: str,
        candidates: Sequence[MatchCandidate],
        brand: Optional[str] = None,
        model: Optional[str] = None,
        variant: Optional[str] = None,
        gtin: Optional[str] = None,
    ) -> MatchResult:
        if not candidates:
            return MatchResult(
                matched_product_id=None,
                confidence=0.0,
                method="no_candidates",
                is_match=False,
            )

        incoming_attrs = extract_attributes(
            title=title,
            explicit_brand=brand,
            explicit_model=model,
            explicit_variant=variant,
            explicit_gtin=gtin,
        )

        candidate_attrs_list = [
            extract_attributes(
                title=c.canonical_name,
                explicit_brand=c.brand,
                explicit_model=c.model,
                explicit_variant=c.variant,
                explicit_gtin=(c.attributes or {}).get("gtin") if c.attributes else None,
            )
            for c in candidates
        ]

        q_clean = normalize_text(incoming_attrs.core_title or incoming_attrs.normalized_title, remove_noise=True)
        cand_clean = [
            normalize_text(ca.core_title or ca.normalized_title, remove_noise=True)
            for ca in candidate_attrs_list
        ]
        tfidf_sims = self._tfidf_similarities(q_clean, cand_clean)

        best_score = 0.0
        best_id: Optional[int] = None
        last_rejection: Optional[str] = None

        for candidate, cand_attrs, tfidf_sim in zip(candidates, candidate_attrs_list, tfidf_sims):
            score, rejection = self.score_pair(incoming_attrs, cand_attrs, tfidf_sim)
            if rejection:
                last_rejection = rejection
                continue
            if score > best_score:
                best_score = score
                best_id = candidate.product_id

        if best_id is not None and best_score >= self.accept_threshold:
            return MatchResult(
                matched_product_id=best_id,
                confidence=best_score,
                method="hybrid_rapidfuzz_tfidf_rules",
                is_match=True,
            )

        return MatchResult(
            matched_product_id=None,
            confidence=best_score,
            method="low_confidence_unmatched" if best_score >= self.ambiguous_threshold else "no_match",
            is_match=False,
            rejection_reason=last_rejection if best_score == 0.0 else "Confidence below match threshold",
        )
