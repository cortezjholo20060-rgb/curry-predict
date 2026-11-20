from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

HomeAway = Literal["Home", "Away"]


class GameIn(BaseModel):
    game_date: date
    opponent: str = Field(min_length=2, max_length=60)
    home_away: HomeAway
    points: int = Field(ge=0, le=100)
    rebounds: int = Field(ge=0, le=40)
    assists: int = Field(ge=0, le=40)
    minutes_played: float = Field(gt=0, le=60)
    shooting_percentage: float = Field(ge=0, le=100, description="Field-goal %, 0-100")

    @field_validator("opponent")
    @classmethod
    def strip_opponent(cls, v: str) -> str:
        return v.strip()


class GameImport(BaseModel):
    games: list[GameIn] = Field(min_length=1, max_length=2000)


class PredictIn(BaseModel):
    """Pregame information: the LATEST AVAILABLE game's stats. Never future-game stats."""
    opponent: str = Field(min_length=2, max_length=60)
    home_away: HomeAway
    points: float = Field(ge=0, le=100)
    rebounds: float = Field(ge=0, le=40)
    assists: float = Field(ge=0, le=40)
    minutes_played: float = Field(gt=0, le=60)
    shooting_percentage: float = Field(ge=0, le=100)
    save: bool = True


class ActualResultIn(BaseModel):
    actual_points: Optional[int] = Field(default=None, ge=0, le=100)
