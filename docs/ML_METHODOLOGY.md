# ML and Recommendation Methodology

## Plain-language overview

PriceLens uses machine learning only when enough trustworthy price observations exist.

It does not invent a forecast or recommendation for a product with insufficient history.

## Step 1: Gather verified prices

The system collects real prices from live retailers and user-submitted observations. Each record retains its source and timestamp.

## Step 2: Prepare a simple price history

The backend removes missing or invalid prices, arranges observations chronologically, and prepares features from earlier prices and recent trends.

Important rule: future values are not used to calculate earlier training features.

## Step 3: Compare forecast approaches

The system can compare:

- A moving-average baseline
- Linear regression
- Random forest, when enough training rows are available

The model with the better tested performance is used for the forecast. When data quality is too poor or a model is unreliable, the app reports insufficient data.

## Step 4: Show a user-facing result

The recommendation engine can return:

| Result | Meaning |
| --- | --- |
| `BUY NOW` | The current verified price is low compared with its historical pattern |
| `WAIT` | The price appears high or may fall in the short term |
| `INSUFFICIENT DATA` | There is not enough reliable history to give responsible guidance |

The UI explains these labels in plain language. It does not invent confidence percentages.

## Product matching

Before a forecast or comparison is produced, the application tries to ensure listings represent the same product.

It compares normalized names and attributes such as:

- Brand
- Model
- Storage
- RAM
- Color
- Pack size
- Variant tier

Conflicting variants remain separate rather than being combined incorrectly.

## Data integrity rules

- No hardcoded product prices
- No generated chart points
- No fabricated forecasts
- No confidence numbers invented without evidence
- Existing observations are retained
- Recommendations are suppressed when evidence is insufficient
