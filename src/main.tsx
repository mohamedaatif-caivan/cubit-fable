import { render } from 'preact';
import { App } from './ui/App';
import { initOverlays } from './actions';
import { registerServiceWorker } from './pwa';
import './styles.css';

initOverlays();
render(<App />, document.getElementById('app')!);
registerServiceWorker();
