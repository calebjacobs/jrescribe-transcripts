# Picking a direction: three strategies compared

Analysis date: 2026-08-29. Companion to the congress copy-trade tracker in
this repo. Nothing here is financial advice; it's public-records and
public-data analysis.

## The scorecard

| | 1. Congress copy-trading | 2. Trump/admin proximity | 3. Electricity |
|---|---|---|---|
| Edge source | Members' information advantage surviving the 45-day lag | Government cash actually moving into a company | Structural US power shortage vs AI demand |
| Evidence | NANC ETF +~14pts vs SPY since 2023; edge is real but small and concentrated in few members | Gov't-stake basket crushing SPY (MP +276%, Trilogy +204%, Intel +77% YTD); tweet/mention pops revert in days | Goldman: 9.3 GW shortfall 2026 → 45 GW by 2028; VST/CEG/TLN signing 20-yr hyperscaler PPAs |
| Robinhood-executable | Yes — shares (automated by this repo) | Yes — shares on announcement | Yes — VST, CEG, TLN, NRG, GEV, CCJ, XLU |
| Cadence | Daily, systematic | Episodic (a few events/quarter) | Buy-and-hold core position |
| Key risk | Edge is small; ban legislation would kill it | One-politician risk; small-cap round-trips; sunsets with the administration | Already ran hard 2024-26; a capex bust or AI slowdown hits it |
| Verdict | Keep — it's built and free | Yes, but **only announced money, never mentions** | Strongest risk-adjusted core |

## 2. The Trump-proximity strategy — split it in two

**(a) Mentions, meetings, praise, photo-ops — don't trade these.** The
event-study literature from the first term is unusually consistent:
company-specific presidential tweets/mentions move the stock ~0.25–1% the
same day, the move peaks within about two hours, and it reverses over the
following days. By the time a retail trader reads the headline, they are
the exit liquidity. A "Dell got mentioned" trade is this class.

**(b) Announced government money — this is the real strategy.** New in this
administration: the US government takes direct equity stakes and signs
price-floor/offtake deals. The basket has been extraordinary: MP Materials
+276% after the DoD's 15% stake and rare-earth price floor; Trilogy Metals
+204%; Intel +77% YTD after the $8.9B / 9.9% stake; Lithium Americas +50%
(the "worst" one). CNN's line: "Uncle Sam is outperforming the S&P 500."
The government now holds stakes in ~26 companies and keeps adding (quantum
names got $2B+ in stakes/funding recently).

Why it works when mentions don't: an equity stake or DoD contract is a
durable cash-flow and policy-support event, not sentiment — and the
government is a shareholder with an incentive to keep helping.

Rules if you run it:
- Trigger ONLY on official announcements (White House / DoD / DOE / Commerce
  press releases or the company's 8-K) of an equity stake, loan-with-warrants,
  price floor, or major offtake. Never on meetings, donations, or name-drops.
- Anticipating via donations/meeting calendars doesn't work mechanically:
  FEC data discloses quarterly with lag, and meeting calendars aren't
  public in advance. You'd be guessing.
- Size by company quality: profitable large caps (Intel, MP) can take real
  size; micro-cap explorers get lottery-ticket sizing or a pass — Trilogy
  spiked $2.09 → $10.60 → $3.62 within weeks. Chasing the day-one pop in
  small names is how you buy the top.
- Know the expiry: this strategy dies with the administration (or earlier
  — see the Aug 2026 backlash-risk coverage). It is a trade, not a thesis.

## 3. Electricity — the pro edge vs the retail edge

The trader you remember is almost certainly a **nodal power / FTR /
congestion trader**. The "laws of physics" framing is accurate: electricity
can't be stored at scale, supply and demand must balance every second,
flows obey grid physics, and demand follows weather — so prices at specific
grid nodes are genuinely forecastable with weather models plus outage and
transmission data. That edge is real. It is also **completely inaccessible
from Robinhood**: it requires ISO market registration (PJM/ERCOT), posted
collateral, nodal data feeds, and physics/weather modeling. Robinhood
doesn't list electricity futures at all, and its natural gas futures are
the famous retail "widow-maker" — the opposite of predictable.

The retail-accessible version of the same physics is the **structural
shortage trade**: AI datacenter demand is forecast to double (31 GW → 66 GW
by 2027, per Goldman), the EIA expects record US power use through 2027,
and Goldman models a 9.3 GW supply shortfall in 2026 widening to 45 GW by
2028. Merchant generators with existing nuclear/gas fleets are converting
that scarcity into 20-year contracts: Vistra with AWS and Meta (~3.8 GW),
Constellation with Microsoft (Three Mile Island restart) and Meta, Talen
with Amazon (~2 GW). Robinhood tickers: VST, CEG, TLN, NRG (generators),
GEV / PWR / ETN (grid buildout), CCJ / URNM (uranium), XLU (boring
version). This is a multi-year core holding you add to, not a daily signal
system — and yes, it has already run hard, so it's a "buy, hold, add on
weakness" position, not a moonshot entry.

## The recommendation

These three aren't competitors — they're different layers:

1. **Core (~60–70% of the experiment):** the electricity shortage basket.
   Strongest structural story, no single-politician dependency, pure
   shares.
2. **Event overlay (~20–30%):** announced government-money trades, with the
   rules above.
3. **Systematic feed (already running, ~10%):** the congress tracker brief.

The one clearly wrong answer is the one in the question: **going all-in on
any single name or single strategy.** Trilogy's round trip is what all-in
looks like when the timing is off by two weeks. The Pelosi-copier's story
worked because leverage met a bull market; the same behavior in 2022 would
have ended the experiment.

## Sources

- [CNN — Uncle Sam is outperforming the S&P 500](https://www.cnn.com/2025/11/17/investing/equity-stakes-government-stock-market)
- [Fortune — Trump backlash adds new risks to the stocks the government owns](https://fortune.com/2026/08/29/trump-backlash-risks-government-stocks-intel-mp-materials-trilogy-metals/)
- [Opening Bell Daily — quantum stock stakes](https://www.openingbelldailynews.com/p/trump-quantum-stock-picks-investing-government-stakes)
- [PLOS One — effect of Trump's Twitter messages on the US stock market](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0229931)
- [Univ. of Richmond — company-specific tweets event study](https://scholarship.richmond.edu/honors-theses/1484/)
- [Yes Energy — what is FTR trading](https://www.yesenergy.com/blog/what-is-ftr-trading-and-how-does-it-work)
- [Firstcard — Robinhood futures contracts and fees](https://www.firstcard.app/learn/robinhood-futures-trading)
- [Daily Upside — Vistra earnings and AI datacenter power](https://www.thedailyupside.com/industries/energy/energy-companies-report-as-they-try-to-feed-power-hungry-ai-data-centers/)
- [Utility Dive — nuclear data-center supply deals](https://www.utilitydive.com/news/constellation-vistra-pseg-nuclear-data-center/719206/)
- [Motley Fool — Constellation vs Vistra](https://www.fool.com/investing/2026/06/22/better-ai-energy-stock-constellation-energy-or-vis/)
