import { Bot } from 'grammy';
import { config } from '../config.js';

export const bot = new Bot(config.botToken);

export const hasHttpsWebapp = () => config.webappUrl.startsWith('https://');
export const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
