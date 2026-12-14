/** Entry point (loaded by index.html). */
import '../ui/styles.css';
import { startApp } from './app';

const root = document.getElementById('app');
if (root === null) throw new Error('index.html is missing <div id="app">');
startApp(root, window);
