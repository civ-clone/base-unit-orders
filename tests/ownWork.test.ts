import { Game, defaultGame } from '@civ-clone/core-game';
import PendingEffect from '@civ-clone/core-pending-effect/PendingEffect';
import { expect } from 'chai';
import { knowWork } from '../ownWork';

describe('knowWork', (): void => {
  it('should have a game finish what’s owed there, as the default one would', (): void => {
    const game = new Game(),
      finished: unknown[] = [],
      target = { id: () => '1' } as any;

    defaultGame.pendingEffects.handler('test:work', (effect, ...context) =>
      finished.push(effect.handler(), ...context)
    );

    const effect = new PendingEffect('test:work', target, {});

    game.pendingEffects.register(effect);
    expect(() => game.pendingEffects.discharge(effect)).to.throw();

    knowWork(game);
    game.pendingEffects.register(effect);
    game.pendingEffects.discharge(effect, 'action');
    expect(finished).to.eql(['test:work', 'action']);
    expect(game.pendingEffects.entries()).to.eql([]);

    // What a game already knows of its own stays so, and the default one is left as it is.
    const own = new Game();

    own.pendingEffects.handler('test:work', () => finished.push('own'));
    knowWork(own);
    knowWork(defaultGame);
    own.pendingEffects.register(effect);
    own.pendingEffects.discharge(effect);
    expect(finished).to.eql(['test:work', 'action', 'own']);
  });
});
