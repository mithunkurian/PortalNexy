"use strict";
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
let instant=Date.parse('2026-11-20T15:30:00Z');
class Clock extends Date {constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}}
const context={window:{},document:{addEventListener(){}},Date:Clock,Intl};
let source=fs.readFileSync(path.resolve(__dirname,'../atlas-live.js'),'utf8');
const exportsLine='return {view, enter, leave, setUser};';assert.ok(source.includes(exportsLine));
source=source.replace(exportsLine,'return {inspect(value){data=value;return {status:plainStatus(),counts:glanceCounts()};}};');
vm.runInNewContext(source,context);
const inspect=context.window.AtlasLive.inspect;
function fixture(){return {published_at:new Clock().toISOString(),source_at:new Clock().toISOString(),source_valid:true,execution_enabled:true,
 schedule:{enabled:true,rescan_minutes:15},daily:{market_day:'2026-11-20',job_status:'complete',stages:[{id:'screening',count:0}],next_scan_at:'2026-11-20T15:45:00Z'},
 daily_counts:{market_day:'2026-11-20',trades:0,scans_completed:4,scans_stopped:3},position_health:{active_intents:0},automatic_start:{enabled:true,manual_stop:false}};}
let data=fixture();assert.match(inspect(data).status.title,/no eligible stocks/);
data.source_valid=false;assert.match(inspect(data).status.title,/fresh data check/);assert.match(inspect(data).status.action,/No login request is confirmed/);
assert.doesNotMatch(inspect(data).status.action,/Log into|Check that Gateway is running/);
data.phase='authentication_required';assert.match(inspect(data).status.title,/Paper login required/);
delete data.phase;
data.position_health.active_intents=1;assert.match(inspect(data).status.title,/position or order needs attention/);
data=fixture();data.source_valid=false;data.daily.job_status='running';assert.match(inspect(data).status.title,/awaiting a current update/);
data=fixture();data.published_at='2020-01-01T00:00:00Z';assert.match(inspect(data).status.title,/Live status unavailable/);
data=fixture();data.daily.job_status='failed';data.daily.failure={check:'quote_freshness'};
assert.match(inspect(data).status.why,/stock price was unavailable/);assert.doesNotMatch(inspect(data).status.title,/no eligible/);
data.daily.failure={kind:'analysis_rejected'};assert.match(inspect(data).status.why,/does not identify a more precise cause/);
data=fixture();data.automatic_start.day_blocked=true;assert.match(inspect(data).status.action,/explicitly ask to resume/);
data.automatic_start.user_override=true;assert.doesNotMatch(inspect(data).status.title,/deadline missed/);
data=fixture();data.automatic_start.manual_stop=true;assert.match(inspect(data).status.title,/Stop or safety halt/);
data=fixture();data.position_health={active_intents:1,state:'hold',last_review:{observed_at:new Clock(instant-61000).toISOString()}};
assert.match(inspect(data).status.title,/health needs attention/);
data.position_health.last_review.observed_at=new Clock().toISOString();assert.match(inspect(data).status.title,/Watching your open trade/);
data.position_health.state='exit';assert.match(inspect(data).status.title,/confirming closure/);
data=fixture();data.daily.stages[0].count=4;assert.doesNotMatch(inspect(data).status.title,/no eligible/);
delete data.daily_counts;assert.match(inspect(data).counts,/not arrived/);
data=fixture();data.daily_counts.market_day='2026-11-19';assert.match(inspect(data).counts,/not arrived/);
data=fixture();data.daily_counts.trades=-1;assert.match(inspect(data).counts,/not arrived/);
instant=Date.parse('2026-11-20T18:00:00Z');data=fixture();data.daily.next_scan_at=null;
assert.match(inspect(data).status.title,/No more new scans today/);
data.source_valid=false;assert.match(inspect(data).status.title,/No more new scans today/);assert.match(inspect(data).status.action,/No login action is requested/);
data.position_health.active_intents=1;assert.match(inspect(data).status.title,/position or order needs attention/);
instant=Date.parse('2026-11-20T17:47:00Z');data=fixture();data.daily.next_scan_at=null;data.daily.job_status='failed';data.daily.failure={check:'quote_freshness'};
assert.match(inspect(data).status.next,/No further scans are scheduled today/);
assert.match(inspect(data).status.why,/stock price was unavailable/);
console.log('Status first: fresh/stale outage, open commitment, unknown failure, explicit locks, Hold/Exit, cutoff and honest counters passed.');
