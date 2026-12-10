// Minecraft: an app of apps. WorldAtlas (your world's map), Farms (farm designs: 3D layers and supply lists) and
// Design (a photo made into block art: a materials list and where every block goes), each opened from here.
import { childrenOf } from '../index.js';
import { renderHub } from '../hub.js';

export function mount(host) {
  renderHub(host, childrenOf('minecraft'));
}
