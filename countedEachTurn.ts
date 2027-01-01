import StrategyNote, {
  generateKey,
} from '@civ-clone/core-strategy/StrategyNote';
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
export const countedEachTurn = (name: string): CountedEachTurn => {
  const keyFor = (by: Unit | City): string => generateKey(name, by),
    of = (by: Unit | City, { strategyNotes, turn }: CountedGame): number => {
      const [when, count] = strategyNotes
        .getByKey<[number, number]>(keyFor(by))
        ?.value() ?? [0, 0];

      return when === turn.value() ? count : 0;
    };

  return {
    add: (by, game): void =>
      game.strategyNotes.replace(
        new StrategyNote(keyFor(by), [game.turn.value(), of(by, game) + 1])
      ),
    forget: (by, { strategyNotes }): void => {
      const note = strategyNotes.getByKey(keyFor(by));

      if (note) {
        strategyNotes.unregister(note);
      }
    },
    of,
  };
};

export default countedEachTurn;
