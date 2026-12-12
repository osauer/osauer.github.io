#!/usr/bin/env node
// Capture real Desk components with an explicitly synthetic, frozen data fixture.
// Run only against an isolated -simulate instance. No live accounts or providers.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out=path.resolve(process.argv[2] || 'output/desk-captures');
const base=process.argv[3] || 'http://127.0.0.1:8891/';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Loopback simulation required');
fs.mkdirSync(out,{recursive:true});
// Frozen Friday 11 December 2026 at 10:20 EST (15:20 UTC / 16:20 CET).
const sessionDay='2026-12-11', priorDay='2026-12-10';
const frozen='2026-12-11T15:20:00.000Z', now=Date.parse(frozen), recent=new Date(now-15000).toISOString();
const openISO='2026-12-11T14:30:00Z', closeISO='2026-12-11T21:00:00Z', priorCloseISO='2026-12-10T21:00:00Z';
const today=new Date().toISOString().slice(0,10);
// This changes fixture data, never rendered labels, HTML, CSS, or warning elements.
function normalize(v,key=''){
 if(Array.isArray(v))return v.map(x=>normalize(x,key));
 if(v&&typeof v==='object'){
  const x=Object.fromEntries(Object.entries(v).map(([k,value])=>[k,normalize(value,k)]));
  if(Array.isArray(x.points)&&x.points.length>10&&x.points[0]?.at&&(x.points[0].at.startsWith(sessionDay)||x.points[0].at.startsWith(today))){
   x.points.forEach((p,i)=>{if(p.at)p.at=new Date(Date.parse(openISO)+i/Math.max(1,x.points.length-1)*50*60000).toISOString()});
   for(const k of ['session_open','session_start','from'])if(k in x)x[k]=openISO;
   for(const k of ['session_close','session_end','to'])if(k in x)x[k]=closeISO;
   if(x.reference_at)x.reference_at=priorCloseISO;
  }
  return x;
 }
 if(typeof v==='string'){
  if(key==='regular_close_at')return priorCloseISO;
  v=v.replace(/21 days to expiry/g,'13 days to expiry').replace(/21 sessions from expiry/g,'13 days from expiry');
  if(key!=='day'&&key!=='date'){
   v=v.replace(/20261016/g,'20261224').replace(/2026-10-16/g,'2026-12-24').replace(/16 Oct 2026/g,'24 Dec 2026').replace(/16 Oct 26/g,'24 Dec 26');
   v=v.replace(/20261204/g,'20270204').replace(/2026-12-04/g,'2027-02-04').replace(/4 Dec 26/g,'4 Feb 27');
   v=v.replace(/20261120/g,'20270115').replace(/2026-11-20/g,'2027-01-15').replace(/20 Nov 2026/g,'15 Jan 2027');
  }
  v=v.replace(/Weekend review/g,'Morning brief');
  v=v.replace(/\bCCC\b/g,'AMD').replace(/\bDDD\b/g,'MSFT').replace(/\bSYNX\b/g,'SPY').replace(/\bAAA\b/g,'INTC');
  if(/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v))){
   if(/^(open|close|start|end|resume)$/.test(key)&&v.startsWith(today))return v.replace(today,sessionDay);
   if(v.startsWith(today))return /valid_until|expires|cutoff|deadline/.test(key)?closeISO:recent;
  }
  if(v===today)return sessionDay;
  if(v.startsWith('desk:')&&v.includes(today))return v.replaceAll(today,sessionDay);
 }
 return v;
}
function seedBrief(snapshot){
 snapshot.read_at=frozen;
 for(const issue of snapshot.operations.human_issues||[]){if(issue.source==='proposals'){issue.title='Canary advises reviewing the AMD put';issue.subjects=issue.subjects.filter(s=>s.contract_id===2000);}}
 const rules=snapshot.view.components.find(c=>c.id==='observer:rules')?.observation?.data;
 if(rules){rules.rules=rules.rules.filter(r=>['single_name_exposure','expiry_runway'].includes(r.id));rules.ranked=[0,1];rules.breach_counts={act:2,watch:0};rules.sell_only={active:false,rules:[]};for(const r of rules.rules)if(r.id==='expiry_runway'){r.observed=13;for(const o of r.offenders||[])o.observed=13;}}

 const positions=snapshot.view.components.find(c=>c.id==='observer:positions')?.observation?.data;
 if(positions){
  // Keep AMD as 2 long 145 puts (960 USD) so Portfolio and Decisions match.
  if(Array.isArray(positions.options))positions.options=positions.options.filter(o=>o.con_id!==2001);
  if(Array.isArray(positions.strategies))positions.strategies=positions.strategies.filter(s=>s.id!=='strategy-synthetic-ccc');
  for(const u of positions.by_underlying||[]){
   if(u.underlying==='AMD'&&Array.isArray(u.options))u.options=u.options.filter(o=>o.con_id!==2001);
  }
  const billDates={900010:['2027-02-04',55,'2026-11-20'],900011:['2027-03-10',89,'2026-11-12'],900013:['2027-03-11',90,null]};
  for(const b of positions.bonds||[]){
   const spec=billDates[b.con_id];
   if(!spec)continue;
   const [mat,days,bought]=spec;
   b.maturity=mat;b.days_to_maturity=days;
   if(b.facts){
    b.facts.prior_close_date='2026-12-10';
    if(b.facts.pays_at_maturity){b.facts.pays_at_maturity.date=mat;b.facts.pays_at_maturity.days=days;}
    if(bought&&b.facts.purchase?.date)b.facts.purchase.date=bought;
    if(b.facts.pnl?.benchmark){b.facts.pnl.benchmark.maturity='2027-03-16';b.facts.pnl.benchmark.spread_since='2026-11-18';}
   }
  }
 }

 const account=snapshot.view.components.find(c=>c.id==='observer:account')?.observation?.data;
 if(account?.base_currency_ledger){
  account.base_currency_ledger.cash_ccy=96475;
  if(account.base_currency_ledger.interest?.debit){account.base_currency_ledger.interest.debit={state:'unavailable',reason:'no USD debit row in broker statements'};}
 }
 const regime=snapshot.view.components.find(c=>c.id==='observer:regime')?.observation?.data;
 if(regime){
  regime.composite={cluster_green_count:3,cluster_yellow_count:1,cluster_red_count:1,cluster_ranked_count:5,cluster_unranked_count:0};
  regime.vix_term_structure={status:'ok',vix:18.42,vix3m:19.60,ratio:0.94,as_of:recent};
  regime.credit_spreads={status:'ok',hy_oas:3.12,as_of:recent};
  regime.breadth={status:'ok',pct_above_50dma:58.4,as_of:recent};
  regime.indicators=[
   {name:'VIX/VIX3M',id:'vix_term_structure',group:'volatility',band:'yellow',status:'ok',reading:'0.94 · slight flattening',as_of:recent},
   {name:'Credit spreads',id:'credit_spreads',group:'credit',band:'green',status:'ok',reading:'HY OAS 3.12%',as_of:recent},
   {name:'Funding',id:'funding_stress',group:'funding',band:'green',status:'ok',reading:'CP minus T-bill 14 bp',as_of:recent},
   {name:'Gamma',id:'gamma_zero',group:'gamma',band:'red',status:'ok',reading:'SPX short gamma in sampled model',freshness_class:'context_only',as_of:recent},
   {name:'Breadth',id:'breadth',group:'breadth',band:'green',status:'ok',reading:'58.4% above 50-day average',as_of:recent},
  ];
 }
 const mandate=snapshot.view.components.find(c=>c.id==='observer:mandate')?.observation?.data;
 if(mandate){
  mandate.status_since='2026-12-11T15:05:00Z';
  if(mandate.verdict)mandate.verdict.status_since='2026-12-11T15:05:00Z';
 }

 const proposals=snapshot.view.components.find(c=>c.id==='observer:proposals')?.observation?.data;
 if(proposals){
  delete proposals.budget_reduction;
  proposals.proposals=proposals.proposals.filter(p=>p.bucket!=='budget_reduction');
  for(const p of proposals.proposals){if(p.option_exit)p.option_exit.dte=13;if(p.bucket==='theta_hygiene'){p.order_type='LMT';p.limit_price=4.70;p.tif='DAY';p.position_quantity=2;p.reason='Review the put with 13 days to expiry. The 4.70 USD limit would return 940 USD before fees.';}for(const b of p.blockers||[])if(b.code==='option_rth_closed'){b.code='live_option_quote_required';b.message='option exit requires live option market data';}}
 }
 if(proposals?.cash_sweep){
  const sweep=proposals.cash_sweep;
  sweep.mode='shadow';sweep.shadow=true;sweep.tax_reviewed=true;
  sweep.reserve_state='ready';sweep.reserve_reason='';
  sweep.currency_priority='usd_first';sweep.currency_priority_source='';
  sweep.account_receipt_at=recent;sweep.positions_receipt_at=recent;
  sweep.funding_as_of=recent;sweep.funding_valid_until=new Date(now+300000).toISOString();
  sweep.operational_funding={state:'complete',source:'frozen_synthetic',as_of:recent,policy_fingerprint:'synthetic-policy-v1',currencies:[{currency:'USD',required:5000,available:96475}],obligations:[],gaps:[]};
  sweep.calibration_studies=[];
  sweep.currencies=sweep.currencies.filter(c=>c.currency==='USD');
  const usd=sweep.currencies[0];
  if(usd){
   Object.assign(usd,{cash:96475,settled_cash:96475,settled_cash_source:'broker',trade_date_cash:96475,cash_equivalents:59598,cash_like:156073,committed:0,keep_cash:5000,free:91475,state:'invest',reason:'Keep 5,000 USD in cash. Plan 25,000 USD face value in Treasury bills.'});
   if(usd.bill)usd.bill.days_to_maturity=55;
  }
  for(const proposal of proposals.proposals)if(proposal.cash_sweep)Object.assign(proposal.cash_sweep,{cash:96475,committed:0,free:91475,keep_cash:5000,mode:'shadow'});
  sweep.decision_trace=[{at:recent,mode:'shadow',currency_priority:'usd_first',reserve_state:'ready',policy_id:'synthetic-sweep',policy_version:1,policy_fingerprint:'synthetic-policy-v1',account_receipt_at:recent,positions_receipt_at:recent,operational_funding:sweep.operational_funding,currencies:[{currency:'USD',cash:96475,committed:0,action:'invest',reason:'Plan 25,000 USD face value in Treasury bills; keep the 5,000 USD cash reserve. Planning only; no order sent.',settled_source_kind:'web_account',web_cash_original_as_of:recent}]}];
 }

 snapshot.operations.reviews=[{id:'desk:requested:'+sessionDay,run_id:'synthetic-public-brief',state:'completed',title:'Requested portfolio brief',mode:'mixed',at:'2026-12-11T15:15:00Z',briefing_ready:true,text:'## Your book today\n\nThe synthetic portfolio is up **991 USD** since the prior close. Cash is **96,475 USD** and margin headroom is **170,000 USD**.\n\n**Review concentration.** MSFT represents 27.1% of net liquidation, above the configured 25% limit. Review the position before adding exposure.\n\n**Keep the reserve.** The cash plan keeps a 5,000 USD reserve and proposes 25,000 USD face value in Treasury bills. This is planning only; no order is sent.',briefing:{quiet:false,headlines:[]}}];
 const scheduleClock=value=>{
  if(Array.isArray(value)){value.forEach(scheduleClock);return;}
  if(!value||typeof value!=='object')return;
  const id=value.id||'';
  const due=id==='desk:preclose:'+sessionDay?'20:15':id==='desk:close:'+sessionDay?'21:15':id==='desk:europe:'+sessionDay||id==='desk:weekend:'+sessionDay?'06:00':id==='desk:briefing:europe:'+sessionDay||id==='desk:briefing:weekend:'+sessionDay?'07:30':id==='desk:opening:us_equity:'+sessionDay?'14:45':null;
  if(due){value.due_at=sessionDay+'T'+due+':00Z';value.start_at=value.due_at;value.cutoff_at=value.expires_at=sessionDay+'T'+(due==='21:15'?'22:00':due==='06:00'||due==='07:30'?'12:00':'21:00')+':00Z';}
  Object.values(value).forEach(scheduleClock);
 };
 scheduleClock(snapshot.operations);
 return snapshot;
}
const at=m=>new Date(Date.parse(openISO)+m*60000).toISOString();
let quotes={};
const stock=symbol=>({symbol,con_id:quotes[symbol]?.con_id||0,sec_type:'STK',currency:'USD',exchange:'SMART'});
function opportunities(){
 const contracts=['NVDA','AMD','MSFT'].map(stock);
 const shapes={NVDA:{scale:1,match:true,closes:[118.61,118.55,118.62,118.47,118.4,118.36,118.31,118.37,118.25,118.29,118.44],volume:[182000,143000,171000,122000,160000,137000,149000,128000,548000,267000],trades:[1180,960,1110,870,1040,930,980,880,2240,1420]},
  AMD:{scale:151.24/150.36,match:'pending',closes:[150.31,150.42,150.38,150.55,150.61,150.58,150.66,150.74,150.81,150.48,150.36],volume:[211000,176000,190000,168000,181000,172000,169000,177000,694000,402000],trades:[1320,1150,1210,1100,1180,1120,1090,1140,2950,1980]},
  MSFT:{scale:423.18/423.05,match:false,closes:[422.4,422.61,422.55,422.83,422.71,422.9,422.86,423.02,422.95,423.11,423.05],volume:[96000,88000,91000,84000,90000,87000,83000,89000,94000,86000],trades:[640,610,620,580,605,595,575,600,630,590]}};
 const rows=contracts.map(contract=>{
  const s=shapes[contract.symbol], closes=s.closes.map(x=>+(x*s.scale).toFixed(2));
  const bars=closes.slice(1).map((close,i)=>({start:at(i*5),end:at((i+1)*5),open:closes[i],high:+(Math.max(close,closes[i])+.08).toFixed(2),low:+(Math.min(close,closes[i])-.09).toFixed(2),close,volume:s.volume[i],trades:s.trades[i]}));
  const spike=s.match!==false, confirmed=s.match===true, average={NVDA:152000,AMD:183000,MSFT:89000}[contract.symbol], usualTrades={NVDA:1020,AMD:1180,MSFT:600}[contract.symbol];
  const usual=bars.map(b=>({end:b.end,volume:average,trades:usualTrades}));
  const evidence={version:1,spec:{version:1,template:'volume_turn_v1',revision:'synthetic-public',spike_multiple:3,response_bars:2,baseline_sessions:20},contract,evaluated_at:frozen,observed_at:frozen,session_date:sessionDay,evidence_kind:'current_observation',
   setup_match:confirmed,state:confirmed?'confirmed':spike?'pending':'watching',reasons:confirmed?[]:[spike?'volume_spike_waiting_for_price':'no_volume_spike'],
   ...(spike?{spike_at:at(45)}:{}),...(confirmed?{first_confirmed_at:at(50),first_available_at:at(50),confirmation_type:'rising'}:{}),...(spike?{valid_until:at(56)}:{}),baseline_sessions:20,
   features:spike?{slot_volume:s.volume[8],slot_average:average,spike_multiple:+(s.volume[8]/average).toFixed(2),price_change_pct:+((closes[10]/closes[9]-1)*100).toFixed(2)}:{},
   bars,usual,baseline:[],input_hash:'synthetic-public-'+contract.symbol,price_basis:'unadjusted',volume_basis:'ibkr_historical_trades'};
  return {id:'synthetic-candidate-'+contract.symbol+'-1015',episode_id:'synthetic-episode-'+contract.symbol,contract,state:evidence.state,setup_match:confirmed,reason:confirmed?'volume_spike_price_rising':evidence.reasons[0],eligible:confirmed,hold_reasons:[],evidence,
   ...(contract.symbol==='NVDA'?{disposition:{value:'worth_a_look',at:frozen}}:{})};
 });
 return {lending:lendingMine(),lending_discovery:{rows:[],threshold:50,checked_at:recent,valid_until:new Date(now+180000).toISOString()},
  settings:{revision:1,watchlist_revision:1,watchlist_available:true,mode:'on',symbols:contracts,spike_multiple:3,response_bars:2,allowed_stages:[]},rows,suggested_symbols:[],checked_at:frozen};
}
function lendingMine(){
 const extra={AAPL:[14.2,.3,'Holding'],AMD:[22.6,.4,'Watchlist'],MSFT:[9.8,.3,'Holding · watchlist'],NVDA:[-6.4,.3,'Holding · watchlist'],SPY:[11.3,.3,'Holding'],TLT:[3.1,.5,'Holding']};
 const days=['2026-12-09','2026-12-10','2026-12-11'];
 const rows=Object.entries(extra).map(([symbol,[ytd,rate,origin]])=>{
  const q=quotes[symbol]||{};
  return {symbol,origin,rate,as_of:'2026-12-11T14:00:00Z',state:'ordinary',high_dates:0,history:days.map((day,i)=>({as_of:day+'T14:00:00Z',rate:+(rate+[.02,-.01,0][i]).toFixed(2)})),
   market:{symbol,contract:stock(symbol),status:'available',checked_at:recent,valid_until:new Date(now+300000).toISOString(),price:q.quote_price,price_at:recent,price_kind:'intraday',day_change_pct:q.regular_change_pct,volume:q.volume,volume_date:sessionDay,
    avg_dollar_volume_20d:Math.round(q.quote_price*q.avg_volume),liquidity_as_of:priorDay,ytd_change_pct:ytd,ytd_base_date:'2025-12-31',ytd_as_of:priorDay}};
 }).sort((a,b)=>b.rate-a.rate||a.symbol.localeCompare(b.symbol));
 return {rows,threshold:50,checked_at:recent,valid_until:new Date(now+180000).toISOString()};
}
const SHORT=[
 ['F','Ford Motor Company','N',152640118,158102334,61020000,11.42,-.4,13.1e6,.702e9,14.9,.25],
 ['INTC','Intel Corporation','Q',128413902,121937215,58240000,22.85,1.1,14.6e6,1.38e9,-8.6,.26],
 ['PFE','Pfizer Inc.','N',96302771,92711480,37480000,25.1,-.3,8.4e6,.902e9,-5.2,.25],
 ['TSLA','Tesla, Inc.','Q',84118256,86902413,92400000,251.3,2.4,21.7e6,23.4e9,6.1,.3],
 ['BAC','Bank of America Corporation','N',71806334,69402118,38900000,41.05,.6,8.9e6,1.55e9,12.4,.25],
 ['T','AT&T Inc.','N',68214590,70022871,33100000,27.6,.2,7.6e6,.87e9,18.7,.25],
 ['PLTR','Palantir Technologies Inc.','Q',58742006,61215390,64300000,44.2,3.1,15.2e6,2.71e9,28.3,.28],
 ['VZ','Verizon Communications Inc.','N',49611872,47980215,21400000,43.1,-.2,5.1e6,.86e9,7.4,.25],
 ['XOM','Exxon Mobil Corporation','N',41327660,39118402,15800000,117.4,-.8,3.6e6,1.79e9,9.1,.25],
 ['CSCO','Cisco Systems, Inc.','Q',30915447,32604918,19700000,57.3,.5,4.3e6,1.08e9,4.8,.25],
 ['KO','The Coca-Cola Company','N',22408119,21377006,14600000,68.9,.1,3.2e6,.94e9,10.6,.25],
];
function shortInterest(params){
 const query={kind:'short_interest',sort:params.get('sort')||'short_interest_shares',direction:params.get('direction')==='asc'?'asc':'desc',liquid:params.has('liquid'),price:params.has('price'),persistent:false,listed:params.has('listed'),cover:params.has('cover')};
 const settlement='2026-11-30';
 let rows=SHORT.map(([symbol,name,market,shares,previous,average,price,day,volume,dollars,ytd,fee])=>({symbol,name,market,short_interest_shares:shares,previous_short_interest_shares:previous,average_daily_volume:average,
  days_to_cover:Math.max(1,+(shares/average).toFixed(1)),change_pct:+((shares/previous-1)*100).toFixed(1),settlement_date:settlement,split:false,revised:false,fee_rate:fee,fee_as_of:'2026-12-11T14:00:00Z',
  market_context:{symbol,contract:{symbol,con_id:0,sec_type:'STK',currency:'USD',exchange:'SMART'},status:'available',checked_at:recent,valid_until:new Date(now+300000).toISOString(),price,price_at:'2026-12-11T15:05:00Z',price_kind:'delayed',day_change_pct:day,volume:Math.round(volume),volume_date:sessionDay,avg_dollar_volume_20d:dollars,liquidity_as_of:priorDay,ytd_change_pct:ytd,ytd_base_date:'2025-12-31',ytd_as_of:priorDay}}));
 rows=rows.filter(r=>(!query.liquid||r.market_context.avg_dollar_volume_20d>=1e7)&&(!query.price||r.market_context.price>=5)&&(!query.cover||r.days_to_cover>=3));
 const value=r=>query.sort==='symbol'?r.symbol:query.sort==='fee_rate'?r.fee_rate:query.sort in r?r[query.sort]:r.market_context[query.sort];
 rows.sort((a,b)=>{const av=value(a),bv=value(b),v=typeof av==='string'?av.localeCompare(bv):av-bv;return (query.direction==='desc'?-v:v)||a.symbol.localeCompare(b.symbol);});
 return {query,coverage:{candidates:rows.length,covered:rows.length,pending:0,unavailable:0,complete:true},rows,status:'available',source:'Synthetic FINRA-style fixture',source_url:'https://www.finra.org/finra-data/browse-catalog/equity-short-interest',
  settlement_date:settlement,fetched_at:'2026-12-11T14:00:00Z',checked_at:recent,valid_until:new Date(now+180000).toISOString(),total:rows.length,matching:rows.length,truncated:false};
}
function optionChain(request){
 const underlying={con_id:quotes.NVDA.con_id,symbol:'NVDA',sec_type:'STK',currency:'USD',exchange:'SMART'}, base={version:1,underlying,as_of:'2026-12-11T15:19:50Z',expiries:[],calls:[]};
 if(!request.expiry)return {...base,expiries:['20261218','20261224','20270115','20270219','20270319'].map(date=>({date}))};
 if(request.strike==null)return {...base,expiry:request.expiry,calls:[105,110,115,120,125,130,135].map(strike=>({strike,status:'not_requested'}))};
 const strike=request.strike, code=String(Math.round(strike*1000)).padStart(8,'0');
 return {...base,expiry:request.expiry,contract:{con_id:880120016,symbol:'NVDA',sec_type:'OPT',exchange:'SMART',currency:'USD',local_symbol:'NVDA  '+request.expiry.slice(2)+'C'+code,trading_class:'NVDA',expiry:request.expiry,right:'C',strike,multiplier:100},
  quote:{bid:3.45,ask:3.55,as_of:'2026-12-11T15:19:52Z',data_type:'delayed',status:'quoted'}};
}
let tradingFixture=false, isPhoneCapture=false;
const trading=origin=>({enabled:true,device_registered:true,companion_enrolled:false,companion_name:'',origin,orders:'DAY limit orders and exact Canary proposals',confirmation:'required for each exact order: paired companion (Touch ID or Apple Watch) or passkey',recent_refusals:[]});

function marketFixture(data){
 let seed=20261211;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const changes=[0,0,0];
 const sessions=data.sessions||[];
 const dates=[];let d=new Date('2026-12-10T21:00:00Z');
 while(dates.length<sessions.length){if(![0,6].includes(d.getUTCDay()))dates.unshift(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()-1);}
 if(dates.length){data.latest_session=dates.at(-1);data.as_of=recent;}
 for(const [i,row] of sessions.entries()){
  if(dates[i])row.date=dates[i];
  const shared=(rand()-.48)*1.1;
  for(const [j,series] of [row.spy,row.qqq,row.leaders?.price].entries()){
   if(!series)continue;
   const move=shared*(1+j*.2)+(rand()-.48)*.6;
   changes[j]+=move;series.window_change_pct=i?+changes[j].toFixed(2):0;
   series.change_pct=+move.toFixed(2);series.relative_volume_20=+(0.7+rand()*.8).toFixed(2);
  }
  if(row.breadth)row.breadth.pct_above_50dma=+(46+rand()*14).toFixed(1);
  if(row.leaders?.companies)row.leaders.companies.pct_above_50dma=[60,70,80,90][Math.floor(rand()*4)];
 }
 return data;
}

function dailyHoldingHistory(quote,contract){
 const points=[];let day=new Date(priorCloseISO);
 while(points.length<126){
  if(![0,6].includes(day.getUTCDay())){const i=points.length;points.unshift({at:day.toISOString(),value:+(quote.regular_close*(1-.0005*i+.003*Math.sin(i/3))).toFixed(2)});}
  day.setUTCDate(day.getUTCDate()-1);
 }
 return holdingHistory({range:'6M',source:'Synthetic Canary fixture',points},new URLSearchParams({contract:JSON.stringify(contract),range:'6M'}));
}

function holdingHistory(data, params){
 const contract=JSON.parse(params.get('contract')), range=params.get('range');
 data.contract={...contract,con_id:contract.con_id||quotes[contract.symbol]?.con_id||901001};
 data.coverage_status='available';data.cache={coverage:'complete'};data.price_basis='TRADES';data.regular_hours_only=true;data.as_of=frozen;
 data.interval=range==='1D'?'5 mins':'1 day';data.timestamp_kind=range==='1D'?'instant':'session_date';
 if(range==='1D'){
  const old=data.points;data.points=Array.from({length:10},(_,i)=>({...old[Math.round(i*(old.length-1)/9)],at:at(i*5)}));
  data.requested_start=at(0);
 }else{
  data.points=data.points.filter(p=>p.at.slice(0,10)<sessionDay);
  data.requested_start=data.points[0]?.at;
 }
 const average=quotes[contract.symbol]?.avg_volume||18000000;
 for(const [i,p] of data.points.entries()){
  p.low=+(p.value*.999).toFixed(2);p.high=+(p.value*1.001).toFixed(2);
  p.volume=Math.round(average*(range==='1D'?(.85+(i%4)*.12)/78:(.85+(i%7)*.05)));
 }
 data.start=data.points[0]?.at;data.end=data.points.at(-1)?.at;
 return data;
}

const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:2,reducedMotion:'reduce',colorScheme:'light'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.clock.setFixedTime(new Date(frozen));
let snapshot, sourceRevision;

await page.addInitScript({content:`{
 const original=window.fetch.bind(window);let fixture;
 window.fetch=async(...args)=>{
  const url=String(args[0]);
  if(url.includes('/api/live')&&fixture?.meta?.simulated){
   const encoder=new TextEncoder();let timer;
   return new Response(new ReadableStream({start(controller){const send=()=>controller.enqueue(encoder.encode('event: snapshot\\ndata: '+JSON.stringify(fixture)+'\\n\\n'));send();timer=setInterval(send,1000);args[1]?.signal?.addEventListener('abort',()=>{clearInterval(timer);controller.close();},{once:true});},cancel(){clearInterval(timer);}}),{headers:{'Content-Type':'text/event-stream'}});
  }
  const response=await original(...args);
  if(url.includes('/api/snapshot')&&response.ok)fixture=await response.clone().json();
  return response;
 };
}`});
await page.route('**/api/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname==='/api/live'){await route.continue();return;}
 if(url.pathname==='/api/settings/cash-priority'){
  await route.fulfill({contentType:'application/json',json:{revision:1,effective_priority:'usd_first',currency_priority:'usd_first',source:'synthetic fixture',as_of:recent,writable:false,reason:'Read-only synthetic preview; no preference changes.'}});return;
 }
 if(url.pathname==='/api/opportunities'){
  await route.fulfill({contentType:'application/json',body:JSON.stringify(opportunities())});return;
 }
 if(url.pathname==='/api/research/screen'&&url.searchParams.get('kind')==='short_interest'){
  await route.fulfill({contentType:'application/json',body:JSON.stringify(shortInterest(url.searchParams))});return;
 }
 if(url.pathname.startsWith('/api/trading/')){
  const step=url.pathname.slice('/api/trading/'.length);
  if(tradingFixture&&step==='status'){await route.fulfill({contentType:'application/json',json:trading(new URL(base).origin)});return;}
  if(tradingFixture&&step==='opportunity-options'){await route.fulfill({contentType:'application/json',json:optionChain(route.request().postDataJSON()||{})});return;}
  await route.fulfill({status:403,contentType:'application/json',json:{error:'The capture fixture answers option discovery only; no order is previewed or sent.'}});return;
 }
 const response=await route.fetch();
 if(!response.headers()['content-type']?.includes('json')){await route.fulfill({response});return;}
 let data=await response.json();
 if(url.pathname==='/api/snapshot'){
  if(data.meta?.simulated!==true)throw Error('Refusing a non-simulation source');
  sourceRevision=data.meta.build.revision;
 }
 data=normalize(data);
 if(url.pathname==='/api/snapshot'){
  snapshot=data=seedBrief(data);fs.writeFileSync(path.join(out,'synthetic-snapshot.json'),JSON.stringify(data,null,2));
  const positions=data.view.components.find(c=>c.id==='observer:positions')?.observation?.data;
  for(const row of positions?.by_underlying||[])if(row.underlying_quote?.symbol)quotes[row.underlying_quote.symbol]=row.underlying_quote;
  for(const row of positions?.by_underlying||[]){const q=row.underlying_quote||row.stock;if(q&&row.history?.points){const contract={con_id:q.con_id,symbol:q.symbol,sec_type:'STK',currency:q.currency,exchange:q.exchange};row.history=holdingHistory(row.history,new URLSearchParams({contract:JSON.stringify(contract),range:'1D'}));row.history.ranges={'6M':dailyHoldingHistory(q,contract)};}}
  if(tradingFixture)data.meta.trading=trading(new URL(base).origin);
 }
 if(url.pathname==='/api/market/read'&&Array.isArray(data?.tags)&&isPhoneCapture){data.tags=data.tags.slice(0,1);}
 if(url.pathname==='/api/market/tape')data=marketFixture(data);
 if(url.pathname==='/api/market/history')data=holdingHistory(data,url.searchParams);
 await route.fulfill({response,json:data});
});
const settle=async()=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(700);};
const click=async selector=>{await page.locator(selector).first().click();await settle();};
const captured=[];
const capture=async(name,selector,until)=>{
 await settle();
 await page.evaluate(()=>scrollTo(0,0));
 let clip;
 if(selector)clip=await page.locator(selector).first().evaluate((e,until)=>{const r=e.getBoundingClientRect(),stop=until&&e.querySelector(until);return {x:Math.max(0,r.x+scrollX),y:Math.max(0,r.y+scrollY),width:r.width,height:stop?stop.getBoundingClientRect().top-r.top+1:r.height}},until);
 await page.screenshot({path:path.join(out,name.replace(/\.(webp|jpg)$/,'.png')),...(clip?{clip,fullPage:true}:{}),animations:'disabled'});
 captured.push(name);console.log(name,selector||'viewport');
};
const open=async(query='')=>{
 await page.goto(new URL(query,base).href);await page.locator('#page-subnav').waitFor({state:'attached'});await settle();
 const close=page.getByRole('button',{name:'Close conversation',exact:true});if(await close.isVisible())await close.click();await settle();
};
const chooseCall=async(name,phone)=>{
 tradingFixture=true;
 if(phone)await page.setViewportSize({width:390,height:1200});
 await open('?view=market');
 await click('[data-state-key="opportunity:category:volume"]');
 await page.locator('.opportunity-chart').waitFor();
 await click('[data-state-key="opportunity:review"]');
 const ticket=page.locator('dialog.trading-dialog');
 await ticket.waitFor({state:'visible'});
 const optBtn=ticket.getByRole('button',{name:/Option|Call/i}).first();
 if(await optBtn.isVisible()){await optBtn.click();await settle();}
 await ticket.locator('select[aria-label="Expiry"] option[value="20270115"]').waitFor({state:'attached'});
 await ticket.locator('select[aria-label="Expiry"]').selectOption('20270115');
 await ticket.locator('select[aria-label="Call strike"] option[value="120"]').waitFor({state:'attached'});
 await ticket.locator('select[aria-label="Call strike"]').selectOption('120');
 await ticket.getByText('Bid 3.45 / ask 3.55',{exact:false}).waitFor();
 await ticket.getByLabel('Contracts to buy').fill('2');await ticket.getByLabel('Limit premium per unit (USD)').fill('3.50');
 await page.evaluate(()=>document.activeElement?.blur());
 await capture(name,'dialog.trading-dialog');
 tradingFixture=false;
};
async function pass(device,theme){
 await page.emulateMedia({colorScheme:theme});
 const phone=device==='phone', name=n=>(phone?'phone-':'desk-')+n+(theme==='dark'?'-dark':'')+'.webp';
 isPhoneCapture=phone;
 await page.setViewportSize(phone?{width:430,height:1080}:{width:1620,height:1020});
 const only=process.argv[4];
 if(only==='social'){if(!phone&&theme==='light'){await page.setViewportSize({width:1200,height:630});await open();await page.waitForTimeout(2000);await page.screenshot({path:path.join(out,'desk-overview-social.jpg'),type:'jpeg',quality:90,scale:'css',animations:'disabled'});captured.push('desk-overview-social.jpg');}return;}
 if(only==='overview'){await open();await page.locator('.underlying-row').first().waitFor();await page.waitForTimeout(1500);await capture(name('overview'));return;}
 if(only==='fix'){
  await open();await page.locator('.underlying-row').first().waitFor();await page.waitForTimeout(1500);
  await capture(name('overview'));
  if(!phone)await page.setViewportSize({width:1440,height:1000});
  const cashEl=page.locator('.cash-sweep');
  if(await cashEl.count()){
   await cashEl.first().scrollIntoViewIfNeeded();await settle();
   const foldSum=cashEl.locator('[data-state-key="cash:sweep-fold"] > summary');
   if(await foldSum.isVisible()){await foldSum.click();await settle();}
   const curSum=cashEl.locator('details > summary').filter({hasText:'Current sweep details'}).first();
   if(await curSum.isVisible()){await curSum.click();await settle();}
   await capture(name('cash-plan'),'.cash-sweep');
   await capture(name('cash'),'.cash-sweep');
  }
  if(phone)await page.setViewportSize({width:390,height:844});
  await open('?view=decisions');await page.locator('.advice-card').waitFor();await capture(name('decisions'),'.advice-card');
  await open('?view=market');await click('[data-state-key="opportunity:category:volume"]');await page.locator('.opportunity-chart').waitFor();await capture(name('opportunities'),'.opportunity-story');
  return;
 }

 // 1. Overview (Portfolio + Account + Risk band + Holdings)
 await open();await page.locator('.underlying-row').first().waitFor();
 await page.waitForTimeout(1500);
 await capture(name('overview'));
 if(!phone)await page.setViewportSize({width:1440,height:1000});

 // 2. Daily brief
 const briefCtx=page.locator('[data-state-key="portfolio:brief-context"] > summary');
 if(await briefCtx.isVisible()){await briefCtx.click();await settle();}
 const innerBrief=page.locator('.daily-brief > summary');
 if(await innerBrief.isVisible()){await innerBrief.click();await settle();}
 await capture(name('brief'),'.daily-brief');
 if(await briefCtx.isVisible()){await briefCtx.click();await settle();}

 // 3. Cash plan (on Portfolio under Holdings)
 const cashEl=page.locator('.cash-sweep');
 if(await cashEl.count()){
  await cashEl.first().scrollIntoViewIfNeeded();await settle();
  const foldSum=cashEl.locator('[data-state-key="cash:sweep-fold"] > summary');
  if(await foldSum.isVisible()){await foldSum.click();await settle();}
  const curSum=cashEl.locator('details > summary').filter({hasText:'Current sweep details'}).first();
  if(await curSum.isVisible()){await curSum.click();await settle();}
  await capture(name('cash-plan'),'.cash-sweep');
  await capture(name('cash'),'.cash-sweep');
 }

 if(phone)await page.setViewportSize({width:390,height:844});

 // 4. Performance (6M positive synthetic return)
 await open('?view=overview&tab=performance');
 await page.locator('.portfolio-performance-panel').waitFor();
 await click('[data-state-key="performance:period:6m"]');
 await capture(name('performance'),'#workspace','.lending-panel');

 // 5. FX contribution
 await click('[data-state-key="performance:overlay:fx"]');
 const fxSum=page.locator('[data-state-key="performance:fx-details"] > summary');
 if(await fxSum.isVisible()){await fxSum.click();await settle();}
 await page.locator('.fx-plot').waitFor();
 await click('[data-state-key="fx:period:week"]');
 await click('[data-state-key="fx:chart:daily"]');
 await capture(name('fx'),'.fx-panel');
 await capture(name('fx-detail'),'.fx-panel');

 // 6. Account value (YTD with withdrawal marker)
 await click('[data-state-key="performance:overlay:fx"]');
 await click('[data-state-key="performance:basis:account"]');
 await click('[data-state-key="performance:period:ytd"]');
 const flowDot=page.locator('.performance-flow').first();
 if(await flowDot.count())await flowDot.focus();
 await capture(name('account-value'),'.portfolio-performance-panel','.lending-panel');

 // 7. Decisions
 await open('?view=decisions');
 await page.locator('.advice-card').waitFor();
 await capture(name('decisions'),'.advice-card');

 // 8. Risk (Limits) and Mandate
 await open('?view=risk');
 await page.locator('.risk-limits').waitFor();
 await capture(name('risk'),'.risk-limits');

 await open('?view=risk&tab=mandate');
 await page.locator('.mandate-budget').waitFor();
 await capture(name('mandate'),'.mandate-budget');

 // 9. Operations
 await open('?view=operations');
 await page.locator('.ops-daily').waitFor();
 if(phone){for(let i=0;i<5;i++){const b=page.getByRole('button',{name:'Later hours',exact:true});if(await b.isVisible()){await b.click();await settle();}}}
 await capture(name('operations'),'.operations-workspace');

 // 10. Market (Trends + Opportunities + Lending)
 await open('?view=market');
 await page.locator('.insight-chart svg').first().waitFor();
 await capture(name('market-price'),'.insight-chart');
 await capture(name('market-breadth'),'.insight-chart + .insight-chart');

 await click('[data-state-key="opportunity:category:volume"]');
 await page.locator('.opportunity-chart').waitFor();
 await capture(name('opportunities'),'.opportunity-story');

 if(!phone){
  await click('[data-state-key="opportunity:category:lending"]');
  await click('[data-state-key="lending:scope:mine"]');
  await page.locator('.lending-research .lending-candidate').first().waitFor();
  await capture(name('research-borrow'),'.lending-research');
 }

 // 11. Opportunity Call Trade Ticket
 await chooseCall(name('opportunity-call'),phone);
}
try{
 for(const theme of ['light','dark']){await pass('desk',theme);await pass('phone',theme);}
 // Also capture social preview (1200x630 light)
 await page.emulateMedia({colorScheme:'light'});
 await page.setViewportSize({width:1200,height:630});
 await open();await page.locator('.underlying-row').first().waitFor();await page.waitForTimeout(1500);
 await page.screenshot({path:path.join(out,'desk-overview-social.jpg'),type:'jpeg',quality:90,scale:'css',animations:'disabled'});
 captured.push('desk-overview-social.jpg');console.log('desk-overview-social.jpg','social');

 fs.writeFileSync(path.join(out,'capture-receipt.json'),JSON.stringify({sourceRevision,frozen,synthetic:true,themes:['light','dark'],captured,
  fixtures:['snapshot: -simulate book, brief, mandate and market tape (normalized to 2026-12-11)','opportunities: synthetic volume-turn rows, NVDA marked worth a look','lending My stocks: invented ordinary borrow fees','trade ticket: option discovery and one delayed quote only; preview and submission refused'],errors},null,2));
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
