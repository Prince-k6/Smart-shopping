"""Evaluation metrics for price forecasting models."""

from dataclasses import dataclass
import numpy as np
from sklearn.metrics import mean_absolute_error, root_mean_squared_error


@dataclass
class ModelEvaluation:
    model_name: str
    mae: float
    rmse: float
    train_samples: int
    test_samples: int


def evaluate_predictions(
    model_name: str,
    y_true: np.ndarray,
    y_pred: np.ndarray,
    train_samples: int,
) -> ModelEvaluation:
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(root_mean_squared_error(y_true, y_pred))
    return ModelEvaluation(
        model_name=model_name,
        mae=round(mae, 2),
        rmse=round(rmse, 2),
        train_samples=train_samples,
        test_samples=int(len(y_true)),
    )
