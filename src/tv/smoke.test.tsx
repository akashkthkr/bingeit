/** @jsxImportSource @solidtv/solid */
// The screens draw with WebGL on the TV; under test the same tree renders as HTML (the binding's DOM renderer).
import { Config, Text, View, createRenderer } from '@solidtv/solid';
import { describe, expect, it } from 'vitest';

describe('the TV renderer under test', () => {
  it('renders the component tree as HTML that tests can read', () => {
    Config.domRendererEnabled = true;
    document.body.innerHTML = '<div id="app"></div>';
    const { render } = createRenderer({ appWidth: 1920, appHeight: 1080 } as never, 'app');
    render(() => (
      <View x={120} y={512} w={300} h={450}>
        <Text>Dune</Text>
      </View>
    ));
    expect(document.body.textContent).toContain('Dune');
  });
});
