// Valley Forever $0 platform-cost proof. No network.
const scenarios=[100,1000,10000,100000];
for(const users of scenarios){
 const local={compute:0,storage:0,model:0,relay:0,total:0}; // user device + local/demo model
 const r2GB=users*0.05; // 50MB companion archive/user if centrally stored
 const workerReqDay=users*20; // relay/signaling only
 console.log({users,localTotalPerUser:0,centralArchiveGB:r2GB,workersReqPerDay:workerReqDay,
   r2FreeOK:r2GB<=10,workersFreeOK:workerReqDay<=100000});
}
// RunPod comparison from prior spec: 2vCPU $0.06/hr, 10GB vol $0.70/mo
for(const h of [0,1,2,8,24]) console.log(`runpod ${h}h/day $${(h*30.44*0.06+0.70).toFixed(2)}/user/mo`);
