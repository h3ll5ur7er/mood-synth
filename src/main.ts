import { mount } from 'svelte';
import './styles/app.css';
import App from './ui/App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('The page has no #app element');
target.replaceChildren();
mount(App, { target });
