// Cards are suit * 13 + rank (2 through ace). Scores use a category
// followed by five base-16 digits, ordered by poker tie-breaking rules.
(function (root) {
  'use strict'
  const ranks = '23456789TJQKA'
  const suits = '♠♥♣♦'
  const names = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺']
  const unit = 0x100000
  const card = s => suits.indexOf(s[1]) * 13 + ranks.indexOf(s[0])
  const high = mask => 31 - Math.clz32(mask)
  const category = score => score >>> 20
  const straight = new Uint8Array(8192)
  const top = new Uint32Array(8192)
  for (let mask = 1; mask < 8192; mask++) {
    const runs = mask & mask << 1 & mask << 2 & mask << 3 & mask << 4
    straight[mask] = runs ? high(runs) : (mask & 4111) === 4111 ? 3 : 0
    let bits = mask
    for (let offset = 16; bits && offset >= 0; offset -= 4) {
      const rank = high(bits)
      top[mask] |= rank << offset
      bits ^= 1 << rank
    }
  }

  // At most seven cards means a flush cannot coexist with quads or a full house.
  const suitBits = new Uint16Array(4)
  function score(cards) {
    let all = 0, pairs = 0, trips = 0, quads = 0
    suitBits.fill(0)
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i], bit = 1 << (c % 13)
      quads |= trips & bit
      trips |= pairs & bit
      pairs |= all & bit
      all |= bit
      suitBits[c / 13 | 0] |= bit
    }
    for (let i = 0; i < 4; i++) {
      const mask = suitBits[i]
      let bits = mask
      for (let k = 0; k < 4; k++) bits &= bits - 1
      if (bits) return straight[mask] ? 8 * unit + (straight[mask] << 16) : 5 * unit + top[mask]
    }
    if (quads) return 7 * unit + (high(quads) << 16) + (high(all ^ quads) << 12)
    if (trips) {
      const t = high(trips), rest = pairs ^ (1 << t)
      if (rest) return 6 * unit + (t << 16) + (high(rest) << 12)
    }
    if (straight[all]) return 4 * unit + (straight[all] << 16)
    if (trips) return 3 * unit + (high(trips) << 16) + ((top[all ^ trips] >> 4) & 0xff00)
    if (!pairs) return top[all]
    const p = high(pairs), rest = pairs ^ (1 << p)
    if (!rest) return unit + (p << 16) + ((top[all ^ pairs] >> 4) & 0xfff0)
    const q = high(rest)
    return 2 * unit + (p << 16) + (q << 12) + (high(all ^ (1 << p) ^ (1 << q)) << 8)
  }

  const deck = Array.from({length: 52}, (_, i) => i)
  function analyze({hero, board, opponents, villain = [], samples = 40000, simulateOnly = false}) {
    const known = [...hero, ...board, ...villain]
    if (hero.length !== 2 || ![0,3,4,5].includes(board.length) || ![0,2].includes(villain.length)
        || new Set(known).size !== known.length || known.some(c => !deck.includes(c))
        || !Number.isInteger(opponents) || opponents < 1 || opponents > 8
        || !Number.isInteger(samples) || samples < 1) throw Error('请检查牌面和对手人数')
    const remaining = deck.filter(c => !known.includes(c))
    const randomPlayers = opponents - villain.length / 2
    const missing = 5 - board.length
    const exact = !simulateOnly && missing <= 2 && randomPlayers <= 1
    const me = [...hero, ...board], other = [...villain]
    const dist = Array(9).fill(0)
    let wins = 0, ties = 0, total = 0, shares = 0
    function record(a, best, count) {
      total++
      if (a > best) wins++
      else if (a === best) {
        ties++
        shares += 1 / (count + 1)
      }
    }
    // Enumerate all future boards after the flop, even for simulated multiway equity.
    function runout(start, pos) {
      if (pos < 7) {
        for (let i = start; i < remaining.length; i++) {
          me[pos] = remaining[i]
          runout(i + 1, pos + 1)
        }
        return
      }
      const a = score(me)
      dist[category(a)]++
      if (!exact) return
      for (let i = 2; i < 7; i++) other[i] = me[i]
      const fixed = villain.length ? score(other) : -1
      if (!randomPlayers) return record(a, fixed, 1)
      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i] === me[5] || remaining[i] === me[6]) continue
        other[0] = remaining[i]
        for (let j = 0; j < i; j++) {
          if (remaining[j] === me[5] || remaining[j] === me[6]) continue
          other[1] = remaining[j]
          const b = score(other)
          record(a, Math.max(fixed, b), fixed === b ? 2 : 1)
        }
      }
    }
    if (board.length && !simulateOnly) runout(0, 2 + board.length)
    if (!exact) {
      // Seeded partial Fisher-Yates. Each trial draws without replacement.
      let seed = known.reduce((s,c) => (s * 53 + c + 1) >>> 0, 7919 + opponents)
      function random() {
        let t = seed = (seed + 0x6D2B79F5) | 0
        t = Math.imul(t ^ t >>> 15, t | 1)
        t ^= t + Math.imul(t ^ t >>> 7, t | 61)
        return ((t ^ t >>> 14) >>> 0) / 4294967296
      }
      for (let trial = 0; trial < samples; trial++) {
        for (let i = 0; i < missing + 2 * randomPlayers; i++) {
          const j = i + Math.floor(random() * (remaining.length - i))
          const c = remaining[i]
          remaining[i] = remaining[j]
          remaining[j] = c
        }
        for (let i = 0; i < missing; i++) me[7 - missing + i] = remaining[i]
        const a = score(me)
        if (!board.length || simulateOnly) dist[category(a)]++
        for (let i = 2; i < 7; i++) other[i] = me[i]
        let best = -1, count = 0
        for (let p = 0; p < opponents; p++) {
          const cards = p < randomPlayers ? remaining : villain
          const idx = p < randomPlayers ? missing + 2 * p : 0
          other[0] = cards[idx]
          other[1] = cards[idx + 1]
          const b = score(other)
          if (b > best) { best = b; count = 1 }
          else if (b === best) count++
          if (best > a) break
        }
        record(a, best, count)
      }
    }
    const boards = dist.reduce((x,y) => x + y)
    return {win:wins/total, tie:ties/total, loss:(total-wins-ties)/total, equity:(wins+shares)/total,
      total, exact, boards, dist:dist.map(n => n / boards)}
  }
  const api = {ranks, suits, deck, names, card, score, category, analyze}
  if (typeof module !== 'undefined') module.exports = api
  else root.Poker = api
})(globalThis)
