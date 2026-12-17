/**
 * The colour law has to fail when it is broken, or it is decoration.
 *
 * These three cases are the ones that cost a design system its authority:
 * a screen that paints the act without declaring it, a screen that paints two,
 * and a screen that declares the act and so must show money in ink.
 */
import { act, create } from 'react-test-renderer';
import { Text, View } from 'react-native';

import { ActScope, useClaimAct, useFigureInk } from './act';
import { Figure } from './type';
import { paper } from '@/theme';

/** Stands in for a painted field, without dragging the whole button in. */
function Painted() {
  useClaimAct();
  return <View />;
}

function Money() {
  return <Text>{useFigureInk()}</Text>;
}

function render(tree: React.ReactElement) {
  let r: ReturnType<typeof create> | undefined;
  act(() => {
    r = create(tree);
  });
  return r!;
}

describe('the act guard', () => {
  it('refuses an orange field on a screen that did not declare one', () => {
    expect(() =>
      render(
        <ActScope>
          <Painted />
        </ActScope>,
      ),
    ).toThrow(/without declaring/);
  });

  it('refuses a second orange field on the same screen', () => {
    expect(() =>
      render(
        <ActScope act>
          <Painted />
          <Painted />
        </ActScope>,
      ),
    ).toThrow(/Two orange fields/);
  });

  it('allows exactly one', () => {
    expect(() =>
      render(
        <ActScope act>
          <Painted />
        </ActScope>,
      ),
    ).not.toThrow();
  });

  it('demotes money to ink on a screen that carries the act', () => {
    const withAct = render(
      <ActScope act>
        <Money />
      </ActScope>,
    );
    expect(withAct.root.findByType(Text).props.children).toBe(paper.ink);
  });

  // The bug this caught: a screen called useFigureInk() in its own body, which
  // sits ABOVE the ActScope that <Screen> renders, so it read the default
  // context and painted the wallet balance orange on an act screen. Asking a
  // <Figure> for the money tone resolves below the provider, where it cannot.
  it('demotes a money Figure, which resolves below the provider', () => {
    const r = render(
      <ActScope act>
        <Figure size="lead" value="412.60" unit="GHS" tone="money" />
      </ActScope>,
    );
    const colours = r.root.findAllByType(Text).map((n) => n.props.style?.[1]?.color);
    expect(colours).toContain(paper.ink);
    expect(colours).not.toContain(paper.money);
  });

  it('leaves money its own colour on a screen that does not', () => {
    const without = render(
      <ActScope>
        <Money />
      </ActScope>,
    );
    expect(without.root.findByType(Text).props.children).toBe(paper.money);
    // And that colour is not the ink it would be demoted to, or the test above
    // would pass for the wrong reason.
    expect(paper.money).not.toBe(paper.ink);
  });
});
