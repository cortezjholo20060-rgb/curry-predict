export type HomeAway = "Home" | "Away";
export interface Game {
  id: string; game_date: string; opponent: string; home_away: HomeAway;
  points: number; rebounds: number; assists: number; minutes_played: number; shooting_percentage: number;
}
export type GameInput = Omit<Game, "id">;
export interface Player { id: string; player_name: string; team: string | null; position: string | null; jersey_number: number | null }
export interface Stats {
  player: Player; total_games: number; games: Game[];
  averages: { points: number; rebounds: number; assists: number; minutes_played: number; shooting_percentage: number } | null;
  highest: Game | null; lowest: Game | null;
}
export interface Prediction {
  id: string; opponent: string; home_away: HomeAway; predicted_points: number; actual_points: number | null;
  prediction_error: number | null; prediction_date: string; input_statistics: Record<string, number>;
  model_version: string; status: "Pending" | "Completed";
}
export interface PredictResult {
  player_name: string; opponent: string; home_away: HomeAway; predicted_points: number; prediction_date: string;
  model_version: string; model_name: string; method: string; input_statistics: Record<string, number>;
  coefficients: Record<string, number>; training_rows: number; warnings: string[]; saved: Prediction | null;
}
export interface Metrics { mae: number; rmse: number; r_squared: number | null }
export interface Evaluation {
  model_name: string; train: Metrics; test: Metrics; training_samples: number; testing_samples: number;
  points: { game_date: string; actual: number; predicted: number; residual: number; split: "train" | "test" }[];
  coefficients: number[]; method: string; warnings: string[]; evaluation_date: string; total_games: number; feature_labels: string[];
}
export interface MatrixDetails {
  model_name: string; features: string[]; feature_labels: string[]; target_dates: string[]; n_games: number;
  dims: { X: number[]; Y: number[]; XtX: number[] };
  X: number[][]; Y: number[][]; Xt: number[][]; XtX: number[][]; XtY: number[][];
  determinant: number; rank: number; condition_number: number; invertible: boolean;
  inverse: number[][] | null; theta: number[][]; theta_lstsq: number[][]; theta_inverse: number[][] | null;
  max_abs_diff_inverse_vs_lstsq: number | null; method_used: string; x_new: number[]; predicted_points: number;
  equation: string; note: string | null;
}
export interface ModelStatus {
  model_name: string; games: number; training_rows: number; ready: boolean; model_version: string | null;
  last_evaluation: { mae: number; rmse: number; r_squared: number | null; training_samples: number; testing_samples: number; evaluation_date: string } | null;
  message: string | null;
}
