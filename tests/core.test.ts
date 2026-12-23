import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildTextFragmentUrl,
  classifyDropPayload,
  parseCfHtmlSourceUrl,
} from '../electron/dropParser';
import {
  CARD_WIDTH,
  estimateCardHeight,
  findNextCardPosition,
  MaterialBoardStore,
} from '../electron/store';
import type { BrowserContext, MaterialCard } from '../src/shared/types';

test('parseCfHtmlSourceUrl extracts SourceURL from Windows CF_HTML', () => {
  const cfHtml = [
    'Version:0.9',
    'StartHTML:0000000105',
    'EndHTML:0000000240',
    'SourceURL:https://example.com/news/2026-ai?id=42&lang=zh',
    '<html><body><p>测试内容</p></body></html>',
  ].join('\r\n');

  assert.equal(
    parseCfHtmlSourceUrl(Buffer.from(cfHtml, 'utf8')),
    'https://example.com/news/2026-ai?id=42&lang=zh'
  );
  assert.equal(parseCfHtmlSourceUrl('<html><body>no source</body></html>'), null);
});

test('buildTextFragmentUrl handles short Chinese text, long text, existing hash, non-http', () => {
  const shortUrl = buildTextFragmentUrl('https://news.example.com/a', '这是一段简短摘录');
  assert.equal(
    shortUrl,
    'https://news.example.com/a#:~:text=' + encodeURIComponent('这是一段简短摘录')
  );

  const longParagraph =
    '我们在收集资料的时候发现，真正决定一篇内容穿透力的往往不是信息数量，而是你能否从大量碎片信息中提取出一条清晰的脉络并保留出处。';
  const longUrl = buildTextFragmentUrl('https://news.example.com/b#section1', longParagraph);
  assert.ok(longUrl.startsWith('https://news.example.com/b#:~:text='));
  assert.ok(longUrl.includes(','));

  const existing = 'https://news.example.com/c#:~:text=foo';
  assert.equal(buildTextFragmentUrl(existing, '另外一段文字'), existing);

  assert.equal(buildTextFragmentUrl('file:///C:/test.html', '本地内容'), 'file:///C:/test.html');
});

test('classifyDropPayload detects text, image, and link drops from Edge', () => {
  const ctx: BrowserContext = {
    ok: true,
    app: 'msedge',
    title: '深度报告：2026 趋势分析',
    url: 'https://report.example.com/2026',
  };

  // Text drop
  const textRes = classifyDropPayload(
    {
      plainText: '关键数据表明用户更偏好低摩擦采集工具。',
      html: '<span>关键数据表明用户更偏好低摩擦采集工具。</span>',
      uriList: '',
      url: '',
      files: [],
    },
    ctx
  );
  assert.ok(textRes);
  assert.equal(textRes.type, 'text');
  assert.equal(textRes.sourceUrl, 'https://report.example.com/2026');
  assert.equal(textRes.sourceTitle, '深度报告：2026 趋势分析');
  assert.ok(textRes.fragmentUrl.includes('#:~:text='));

  // Image drop
  const imgRes = classifyDropPayload(
    {
      plainText: '',
      html: '<img src="https://cdn.example.com/chart.png" alt="增长曲线" />',
      uriList: 'https://cdn.example.com/chart.png',
      url: '',
      files: [],
    },
    ctx
  );
  assert.ok(imgRes);
  assert.equal(imgRes.type, 'image');
  assert.equal(imgRes.imageRemoteUrl, 'https://cdn.example.com/chart.png');
  assert.equal(imgRes.title, '增长曲线');
  assert.equal(imgRes.sourceUrl, 'https://report.example.com/2026');

  // Link drop
  const linkRes = classifyDropPayload(
    {
      plainText: 'https://other.example.com/article',
      html: '<a href="https://other.example.com/article">延伸阅读文章</a>',
      uriList: 'https://other.example.com/article',
      url: 'https://other.example.com/article',
      files: [],
    },
    ctx
  );
  assert.ok(linkRes);
  assert.equal(linkRes.type, 'link');
  assert.equal(linkRes.linkUrl, 'https://other.example.com/article');
  assert.equal(linkRes.title, '延伸阅读文章');
});

test('findNextCardPosition places 15 consecutive cards without overlap', () => {
  const cards: MaterialCard[] = [];
  for (let i = 0; i < 15; i++) {
    const content = i % 3 === 0 ? '短摘录内容' : '这是一段稍微长一点的素材内容。'.repeat(i % 4 + 2);
    const estH = estimateCardHeight({
      type: i % 5 === 0 ? 'image' : 'text',
      content,
      title: '',
      note: '',
      collapsed: content.length > 140,
      sourceUrl: 'https://example.com',
      linkUrl: '',
    });
    const pos = findNextCardPosition(cards, estH);
    cards.push({
      id: `c_${i}`,
      type: i % 5 === 0 ? 'image' : 'text',
      title: '',
      content,
      note: '',
      sourceUrl: 'https://example.com',
      sourceTitle: 'Example',
      fragmentUrl: '',
      linkUrl: '',
      imageFile: '',
      imageRemoteUrl: '',
      color: 'default',
      used: false,
      collapsed: content.length > 140,
      position: pos,
      createdAt: i,
      updatedAt: i,
    });
  }

  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i];
      const b = cards[j];
      const ah = estimateCardHeight(a);
      const bh = estimateCardHeight(b);
      const overlap =
        a.position.x < b.position.x + CARD_WIDTH &&
        a.position.x + CARD_WIDTH > b.position.x &&
        a.position.y < b.position.y + bh &&
        a.position.y + ah > b.position.y;
      assert.equal(overlap, false, `Cards ${a.id} and ${b.id} overlap!`);
    }
  }
});

test('MaterialBoardStore persists boards, active target, cards, groups, edges, and drafts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'materialboard-test-'));
  try {
    const store = new MaterialBoardStore(tmpDir);
    const snap1 = store.getSnapshot();
    assert.equal(snap1.boards.length, 1);
    const firstId = snap1.activeBoardId;

    store.createBoard('选题二：AI工作流');
    const secondId = store.getActiveBoard().id;
    assert.notEqual(secondId, firstId);

    store.addCard(secondId, { type: 'text', content: '第一条素材', sourceUrl: 'https://example.com/1' });
    store.addCard(secondId, { type: 'note', content: '我的观察' });
    const cards = store.getActiveBoard().cards;
    assert.equal(cards.length, 2);

    store.addEdge(secondId, { source: cards[0].id, target: cards[1].id, label: '推导' });
    store.addGroup(secondId, { title: '核心证据' });
    store.saveDraft(secondId, '# 初稿\n内容');

    // Reload from disk to verify atomic persistence
    const reloaded = new MaterialBoardStore(tmpDir);
    const active = reloaded.getActiveBoard();
    assert.equal(active.id, secondId);
    assert.equal(active.cards.length, 2);
    assert.equal(active.edges.length, 1);
    assert.equal(active.edges[0].label, '推导');
    assert.equal(active.groups.length, 1);
    assert.equal(active.draftContent, '# 初稿\n内容');

    reloaded.deleteCard(secondId, cards[0].id);
    assert.equal(reloaded.getActiveBoard().cards.length, 1);
    assert.equal(reloaded.getActiveBoard().edges.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MaterialBoardStore batchUpdatePositions, batchMarkUsed, and batchDeleteItems work atomically', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'materialboard-batch-'));
  try {
    const store = new MaterialBoardStore(tmpDir);
    const boardId = store.getActiveBoard().id;
    store.addCard(boardId, { type: 'text', content: 'A' });
    store.addCard(boardId, { type: 'text', content: 'B' });
    store.addGroup(boardId, { title: 'G1' });

    const board = store.getActiveBoard();
    const [c1, c2] = board.cards;
    const [g1] = board.groups;
    store.addEdge(boardId, { source: c1.id, target: c2.id });

    store.batchUpdatePositions(boardId, [
      { id: c1.id, kind: 'card', position: { x: 100.4, y: 200.6 } },
      { id: c2.id, kind: 'card', position: { x: 100, y: 420 } },
      { id: g1.id, kind: 'group', position: { x: 60, y: 120 } },
    ]);

    const afterPos = store.getActiveBoard();
    assert.deepEqual(afterPos.cards[0].position, { x: 100, y: 201 });
    assert.deepEqual(afterPos.cards[1].position, { x: 100, y: 420 });
    assert.deepEqual(afterPos.groups[0].position, { x: 60, y: 120 });

    store.batchMarkUsed(boardId, [c1.id, c2.id], true);
    assert.equal(store.getActiveBoard().cards.every((c) => c.used), true);

    store.batchMarkUsed(boardId, [c2.id], false);
    assert.equal(store.getActiveBoard().cards[0].used, true);
    assert.equal(store.getActiveBoard().cards[1].used, false);

    store.batchDeleteItems(boardId, [c1.id], [g1.id]);
    const afterDel = store.getActiveBoard();
    assert.equal(afterDel.cards.length, 1);
    assert.equal(afterDel.cards[0].id, c2.id);
    assert.equal(afterDel.groups.length, 0);
    assert.equal(afterDel.edges.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
