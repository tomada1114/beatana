import type { BattleConfig } from "./config.js";
import type { Cell } from "./state.js";

/** Whether two cells are the same cell. */
export function sameCell(first: Cell, second: Cell): boolean {
  return first.col === second.col && first.row === second.row;
}

/** Whether a cell is one of the board's. */
export function isOnBoard(config: BattleConfig, cell: Cell): boolean {
  const { columns, rows } = config.board;
  return cell.col >= 1 && cell.col <= columns && cell.row >= 1 && cell.row <= rows;
}

/** Whether a cell is in the player's territory. */
export function isPlayerCell(config: BattleConfig, cell: Cell): boolean {
  return isOnBoard(config, cell) && cell.col <= config.board.territory;
}

/** Whether a cell is in the enemies' territory. */
export function isEnemyCell(config: BattleConfig, cell: Cell): boolean {
  const { columns, territory } = config.board;
  return isOnBoard(config, cell) && cell.col > columns - territory;
}
