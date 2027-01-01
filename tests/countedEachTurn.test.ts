import { Game } from '@civ-clone/core-game';
import Unit from '@civ-clone/core-unit/Unit';
import { countedEachTurn } from '../countedEachTurn';
import { expect } from 'chai';

// Only what a note is kept by.
const unit = (id: string): Unit =>
  ({ id: () => id, sourceClass: () => Unit } as unknown as Unit);

describe('countedEachTurn', (): void => {
  it('should count what each has done this turn, and start again the next', (): void => {
    const game = new Game(),
      attacks = countedEachTurn('a:attacks'),
      wins = countedEachTurn('a:wins'),
      [one, other] = [unit('1'), unit('2')],
      counts = (): number[] => [
        attacks.of(one, game),
        attacks.of(other, game),
        wins.of(one, game),
      ];

    expect(counts()).to.eql([0, 0, 0]);
    attacks.add(one, game);
    attacks.add(one, game);
    wins.add(one, game);
    expect(counts()).to.eql([2, 0, 1]);
    // As a save has it.
    expect(game.strategyNotes.getByKey('a:attacks-1')?.value()).to.eql([
      game.turn.value(),
      2,
    ]);

    attacks.forget(one, game);
    attacks.forget(other, game);
    expect(counts()).to.eql([0, 0, 1]);

    attacks.add(one, game);
    game.turn.increment();
    expect(counts()).to.eql([0, 0, 0]);
    attacks.add(one, game);
    expect(counts()).to.eql([1, 0, 0]);
  });
});
