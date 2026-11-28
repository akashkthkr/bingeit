import json,sys
ev=json.load(open(sys.argv[1]))['traceEvents']
th={}
for e in ev:
    if e.get('name')=='thread_name': th[(e['pid'],e['tid'])]=e['args']['name']
key=lambda n:[k for k,v in th.items() if v.startswith(n)][0]
W=key('DedicatedWorker'); C=key('Compositor'); R=key('Chrome_InProcRendererThread'); G=key('Chrome_InProcGpuThread')
X=lambda k,name: sorted([(e['ts']/1000,e.get('dur',0)/1000) for e in ev if (e.get('pid'),e.get('tid'))==k and e.get('ph')=='X' and e['name']==name])
fires=[t for t,d in X(W,'WorkerAnimationFrameProvider::BeginFrame')]
gaps=[fires[i]-fires[i-1] for i in range(1,len(fires))]
span=(fires[-1]-fires[0])/1000
draws=X(C,'ProxyImpl::ScheduledActionDraw'); errs=X(C,'GLES2::GetGLError'); mains=X(R,'ThreadProxy::BeginMainFrame'); gpu=X(G,'GPUTask')
print(f"{sys.argv[1].split('/')[-1]}: span {span:.1f} s | worker frames {len(fires)} ({len(fires)/span:.0f}/s), late>25 ms {sum(g>25 for g in gaps)}, >40 ms {sum(g>40 for g in gaps)}, worst {max(gaps):.0f} | page main frames {len(mains)/span:.1f}/s ({sum(d for _,d in mains):.0f} ms) | page compositor draws {len(draws)/span:.1f}/s, GetGLError {sum(d for _,d in errs):.0f} ms | GPU thread busy {sum(d for _,d in gpu):.0f} ms")
