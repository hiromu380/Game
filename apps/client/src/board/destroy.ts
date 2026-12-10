/**
 * 表示物を子ごと破棄する（PixiJS v8 の destroy の落とし穴を避ける）
 *
 * `container.destroy({ children: true })` のように引数を渡すと、子の Graphics が自分で作った
 * 図形（GraphicsContext）は破棄されず、描画の仕組みの側に残り続ける（再生のたびに少しずつ増えていた）。
 * 引数なしの destroy() なら、自分で作った図形だけを破棄し、共有の図形・絵（Texture）には触れない。
 * そこで、子から順に引数なしで破棄する。
 */
import type { Container } from 'pixi.js';

export function destroyTree(node: Container): void {
  // destroy() は親から外すので、写しを回す
  for (const child of [...node.children]) destroyTree(child);
  node.destroy();
}
