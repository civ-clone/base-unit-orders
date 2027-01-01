import City from '@civ-clone/core-city/City';
import { Game } from '@civ-clone/core-game';
import Unit from '@civ-clone/core-unit/Unit';
export type CountedGame = Pick<Game, 'strategyNotes' | 'turn'>;
export interface CountedEachTurn {
  add: (by: Unit | City, game: CountedGame) => void;
  forget: (by: Unit | City, game: Pick<CountedGame, 'strategyNotes'>) => void;
  of: (by: Unit | City, game: CountedGame) => number;
}
/**
 * How often a unit, or a city, has done something this turn, such as attack. Kept in a note under `name` (the rule set's
 *  own, `civ3-unit:attacks`), so that a save has it.
 */
export declare const countedEachTurn: (name: string) => CountedEachTurn;
export default countedEachTurn;
