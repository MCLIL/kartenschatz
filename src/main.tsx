import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/fredoka/600.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import { App } from './app';

registerSW({ immediate: true });
render(<App />, document.getElementById('app')!);
