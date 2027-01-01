import Action from '@civ-clone/core-unit/Action';
import { Game } from '@civ-clone/core-game';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Unit from '@civ-clone/core-unit/Unit';
/** What differs from set to set in what a move brings about. */
export interface MovedOptions {
  /**
   * What an action with an enemy (a sneak attack, a trespass) does to the treaty with them. Without it, nothing is done.
   */
  breakPeace?: (unit: Unit, action: Action) => void;
  /** A unit with fewer moves left than this has none: 0.3, where a road is a third of a move. */
  spent?: number;
}
/** Whether `action` has an enemy: an attack, a capture or a trespass at peace. */
export declare const hasEnemy: (action: Action) => boolean;
/**
 * What follows from a move in any of the games: it's told of, what's there is seen, a unit out of moves is done for the
 *  turn, a transport takes along who's aboard and picks up who's waiting, who leaves one is off its list, and a treaty an
 *  action breaks is broken. The rules' ids are `<prefix>:unit/moved/<what>`.
 */
export declare const movedRules: (
  prefix: string,
  {
    cities: cityRegistry,
    engine,
    transports: transportRegistry,
    units: unitRegistry,
  }: Pick<Game, 'cities' | 'engine' | 'transports' | 'units'>,
  { breakPeace, spent }?: MovedOptions
) => Moved[];
export default movedRules;
