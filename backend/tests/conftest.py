"""Pytest configuration providing an isolated per-test SQLite database and FastAPI TestClient."""

from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from backend.app.database.session import Base, create_db_engine, get_db
from backend.app.core.config import get_settings
from backend.app.main import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_smart_shopping.db"
    models_dir = tmp_path / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr("backend.app.services.ml_forecasting_service.MODEL_ARTIFACTS_DIR", models_dir)
    monkeypatch.setenv("QUICKCOMMERCE_API_KEY", "")
    get_settings.cache_clear()

    engine = create_db_engine(f"sqlite:///{db_file}")
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
