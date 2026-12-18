/*!
 * 树下 / Christmas theme package
 * Copyright (C) 2026 树下 contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
(function () {
  'use strict';
  window.ShuxiaThemes.register({
    id: 'christmas',
    name: '圣诞夜',
    time: { defaultReveal: { month: 12, day: 25, hour: 0, minute: 0 } },
    assetsRoot: 'assets/themes/christmas/',
    icons: { mark: 'tree', object: 'tree', favicon: 'assets/themes/christmas/favicon.svg' },
    audio: {
      // BGM interface only; not loaded or played yet. enabled means a local track is configured, not autoplay.
      enabled: false, src: '', type: '', loop: true, volume: 0.35, fadeMs: 600,
      title: '圣诞夜 · 树下', credit: '', license: ''
    },
    tokens: {
      '--bg': '#07110c',
      '--bg-2': '#0a1711',
      '--text': '#f1e8d5',
      '--muted': '#a8b3a5',
      '--faint': '#748276',
      '--gold': '#e7c88f',
      '--gold-hot': '#f7e2b8',
      '--green': '#8fbf9f',
      '--red': '#b84848',
      '--danger': '#e59a90',
      '--line': 'rgba(231, 200, 143, 0.16)',
      '--line-strong': 'rgba(231, 200, 143, 0.36)',
      '--glass': 'linear-gradient(155deg, rgba(26, 52, 38, 0.78), rgba(9, 22, 15, 0.78))',
      '--panel-dark': 'rgba(4, 12, 8, 0.34)',
      '--serif': '"Songti SC", "STSong", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "SimSun", Georgia, serif',
      '--sans': '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Heiti SC", "Segoe UI", system-ui, sans-serif',
      '--mono': 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace',
      '--shadow': '0 24px 70px rgba(0, 0, 0, 0.34)',
      '--scene-top': '#10261b',
      '--scene-mid': '#08150f',
      '--scene-bottom': '#020705',
      '--scene-glow': 'rgba(231, 200, 143, 0.16)',
      '--scene-veil': 'rgba(3, 9, 6, 0.24)'
    },
    metaColor: '#07110c',
    background: {
      css: 'radial-gradient(ellipse 85% 55% at 50% -12%, rgba(45, 94, 66, 0.52), transparent 62%), radial-gradient(ellipse 48% 40% at 100% 8%, rgba(231, 200, 143, 0.09), transparent 70%), radial-gradient(ellipse 55% 45% at -5% 35%, rgba(80, 130, 105, 0.12), transparent 70%), linear-gradient(180deg, #07110c 0%, #0a1711 45%, #050b08 100%)',
      scene: 'christmas-night',
      layers: [
        { type: 'div', className: 'scene-moon' },
        { type: 'image', src: 'scene-hills.svg', className: 'scene-hills' },
        { type: 'image', src: 'scene-pines.svg', className: 'scene-pines scene-pines-left' },
        { type: 'image', src: 'scene-pines.svg', className: 'scene-pines scene-pines-right' },
        { type: 'image', src: 'scene-cabin.svg', className: 'scene-cabin' },
        { type: 'image', src: 'scene-gifts.svg', className: 'scene-gifts scene-gifts-left' },
        { type: 'image', src: 'scene-gifts.svg', className: 'scene-gifts scene-gifts-right' },
        { type: 'image', src: 'scene-snowfield.svg', className: 'scene-snowfield' }
      ],
      hero: {
        garland: 'scene-garland.svg',
        wreath: 'scene-wreath.svg',
        gifts: 'scene-gifts.svg'
      }
    },
    art: {
      ink: '#08110d',
      gold: '#e7c88f',
      text: '#f1e8d5',
      muted: 'rgba(239, 230, 212, 0.70)',
      sceneTop: '#10261b',
      sceneMid: '#08150f',
      sceneBottom: '#020705',
      sceneGlowWarm: 'rgba(231, 200, 143, 0.14)',
      sceneGlowCool: 'rgba(130, 190, 150, 0.055)',
      frame: 'rgba(231, 200, 143, 0.28)',
      frameSoft: 'rgba(231, 200, 143, 0.10)',
      ground: 'rgba(165, 210, 185, 0.09)',
      starCore: '#efe1bd',
      starGlow: 'rgba(239, 225, 189, 0.55)',
      tree: '#8fbf9f',
      treeLine: 'rgba(120, 170, 135, 0.9)',
      paper: '#f6efe0',
      paperLight: '#fcf7ec',
      paperMid: '#f4ebd8',
      paperShade: '#eadcc3',
      paperInk: '#2e2117',
      paperInkSoft: '#33241a',
      paperMuted: '#6f5438',
      paperFaint: '#9b7a56',
      accent: '#9a6b38',
      accentSoft: 'rgba(142, 100, 48, 0.42)',
      accentLine: 'rgba(142, 100, 48, 0.30)',
      accentFaint: 'rgba(142, 100, 48, 0.18)',
      grainLight: '#ffffff',
      grainDark: '#6d4b2a',
      wash: 'rgba(255, 252, 240, 0.35)',
      seal: '#a43b3b',
      qrBg: '#fcfaf5',
      headerMuted: 'rgba(239, 230, 212, 0.48)',
      footerMuted: 'rgba(239, 230, 212, 0.42)'
    },
    tree: {
      ariaLabel: '一棵挂着灯和祝福的圣诞树',
      starId: 'star',
      slots: [
        [200, 122], [176, 160], [224, 164],
        [156, 202], [242, 206], [200, 236],
        [126, 272], [272, 276], [166, 296], [236, 300],
        [98, 342], [302, 344], [146, 366], [254, 370], [200, 386],
        [66, 412], [132, 420], [200, 406], [268, 420], [334, 412],
        [100, 446], [166, 450], [234, 450], [300, 446]
      ],
      itemOrder: [0, 12, 13, 8, 9, 20, 23, 16, 18, 6, 7, 21, 22, 3, 4, 14, 15, 19, 10, 11, 1, 2, 5, 17],
      decorIds: ['bell', 'envelope', 'snowflake', 'candy', 'moon', 'pinecone', 'ball', 'bell'],
      decorSlots: [1, 4, 6, 9, 11, 14, 16, 22],
      tiers: [
        { top: 300, base: 468, hw: 168, grad: 'url(#treeTierGrad)', lights: [[92, 378, 2, ''], [308, 388, 2.2, '#f4eee0'], [144, 408, 2.1, ''], [256, 414, 2.3, ''], [200, 436, 2, '#f4eee0'], [120, 452, 2.1, ''], [280, 456, 2.2, '']] },
        { top: 236, base: 402, hw: 140, grad: 'url(#treeTierGrad2)', lights: [[124, 300, 2, ''], [276, 312, 2.2, '#f4eee0'], [160, 332, 2.1, ''], [240, 352, 2.2, ''], [200, 370, 2, '#f4eee0']] },
        { top: 172, base: 326, hw: 110, grad: 'url(#treeTierGrad)', lights: [[148, 236, 2.1, ''], [252, 244, 2.2, ''], [176, 282, 2, '#f4eee0'], [224, 290, 2.1, ''], [200, 310, 2.2, '']] },
        { top: 120, base: 258, hw: 80, grad: 'url(#treeTierGrad2)', lights: [[168, 170, 2.1, ''], [232, 186, 2.2, '#f4eee0'], [200, 222, 2, '']] },
        { top: 76, base: 192, hw: 52, grad: 'url(#treeTierGrad)', lights: [[200, 104, 2, '#f4eee0'], [184, 136, 2.1, ''], [216, 148, 2.2, '']] }
      ],
      base: {
        snow: true,
        gifts: [
          { x: 110, y: 494, w: 48, h: 34, color: '#9f373a', ribbon: '#e7c88f', rot: -5 },
          { x: 200, y: 504, w: 58, h: 42, color: '#1f4b34', ribbon: '#e7c88f', rot: 0 },
          { x: 294, y: 496, w: 42, h: 30, color: '#d9c39b', ribbon: '#9a3a3c', rot: 5 }
        ]
      }
    },
    ornaments: ['ball', 'star', 'bell', 'candy', 'envelope', 'snowflake', 'pinecone', 'moon'],
    decor: {
      emoji: [],
      images: []
    },
    emoji: {
      // Emoji need review before being added to the scene. No emoji artwork is enabled in P0.
      review: 'pending',
      items: []
    },
    snow: {
      enabled: true,
      opacity: 0.86,
      colors: ['#eef3e8', '#f0dfbd'],
      densityScale: 1,
      speedScale: 1
    },
    styles: [
      { id: 'tree', name: '圣诞树', description: '挂满装饰与来信的圣诞树', stage: 'tree' }
    ],
    defaultStyle: 'tree',
    copy: {
      brand: '树下',
      brandEn: 'SHUXIA',
      eyebrow: 'SHUXIA · 树下',
      ownerWord: '树主',
      objectWord: '树',
      homeTitleHtml: '把祝福<br>挂在树上。',
      homeLead: '种一棵只属于你的圣诞树。朋友写下的每一个字，会被封进一张可以寄出的贺卡，再由你亲手挂上枝头。',
      homePrimary: '种下第一棵树',
      homeReturn: '回到我的树',
      homeSecondary: '再种一棵',
      homeHelp: '先看看它是怎么用的',
      homeWrite: '写一封',
      homeNote: '不用等邀请：随时可以先「写一封」，信会先存在这台设备里；拿到树主的邀请链接后再选它寄出。收到邀请也可以直接在邀请页写。',
      howTitle: '它是怎么运作的',
      howSteps: [
        ['种一棵树', '树和私钥在你的浏览器里生成，只存在这台设备上。'],
        ['把邀请发给朋友', '朋友打开链接或扫海报，写下一封寄给你的信，并封进一张贺卡。'],
        ['把信挂回树上', '朋友把生成的贺卡或密文字段发给你；你上传图片或粘贴字段，信就会出现在树上。']
      ],
      calloutTitle: '把《树下》分享给朋友',
      calloutText: '宣传海报上的二维码只编码本站地址；它由你的浏览器本地生成，不经过任何第三方，也不会写死域名。',
      inboxTitle: '树上的信',
      stageCaption: '点击挂饰，读一封信',
      emptyTitle: '树上还空着',
      emptyHint: '把邀请发给朋友，等他们把贺卡寄回来；导入后，信就会挂上枝头。',
      inviteTitlePrefix: '给 @',
      inviteTitleSuffix: ' 的树',
      inviteDesc: '树上还空着。写下一份祝福，它会变成一张可以寄出的贺卡——再由你亲手寄给树主。',
      createLabel: '种一棵树',
      writeLabel: '写一封',
      writeHeading: '写一封祝福',
      ownerEyebrow: '你的树',
      letterNoun: '信',
      cardRecipientFallback: '树主',
      cardOwnerLine1: '把这张贺卡发给树主',
      cardOwnerLine2: '树主在《树下》上传这张图片，',
      cardOwnerLine3: '信就会飞到树上。',
      cardCaption: '把这张贺卡发给树主 · 树主在《树下》里上传图片就能拆开',
      footerTagline: '本地优先的冬日信笺',
      promoTitle: '树 下',
      promoSubtitle: 'S H U X I A  ·  把祝福挂上树',
      promoLead: '朋友写下祝福，封进一张贺卡；你把它挂到自己的树上。',
      promoQrCta: '扫码，种下你的第一棵树',
      promoFooter: '所有数据只存在你的浏览器里 · 请先备份你的树'
    }
  });

})();
