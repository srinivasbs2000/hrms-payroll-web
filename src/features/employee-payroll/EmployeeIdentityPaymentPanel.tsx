import {FormEvent,useCallback,useEffect,useMemo,useState} from 'react';
import {
  AllocationMode,
  EmployeeBankAccountView,
  EmployeeBankAccountWrite,
  EmployeeIdentityPaymentApi,
  httpEmployeeIdentityPaymentApi,
  IdentityMismatchView,
  IdentityMismatchWrite,
  PaymentInstructionLineWrite,
  PaymentInstructionView,
  PaymentInstructionWrite,
  PaymentReadinessView,
  PaymentRestrictionView,
  PayrollIdentifierView,
  PayrollIdentifierWrite,
  RevealView,
  validatePaymentInstructionDraft
} from './employee-identity-payment-api';

type Props={
  relationshipId:string;
  currencyCode:string;
  asOf:string;
  permissions:Set<string>;
  api?:EmployeeIdentityPaymentApi;
};

type SensitiveReveal={label:string;value:string;expiresAt:number};
const today=()=>new Date().toISOString().slice(0,10);

export function EmployeeIdentityPaymentPanel({
  relationshipId,currencyCode,asOf,permissions,api=httpEmployeeIdentityPaymentApi
}:Props){
  const [identifiers,setIdentifiers]=useState<PayrollIdentifierView[]>([]);
  const [mismatches,setMismatches]=useState<IdentityMismatchView[]>([]);
  const [banks,setBanks]=useState<EmployeeBankAccountView[]>([]);
  const [instructions,setInstructions]=useState<PaymentInstructionView[]>([]);
  const [restrictions,setRestrictions]=useState<PaymentRestrictionView[]>([]);
  const [readiness,setReadiness]=useState<PaymentReadinessView|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [reveal,setReveal]=useState<SensitiveReveal|null>(null);

  const can=useCallback((permission:string)=>permissions.has(permission),[permissions]);

  useEffect(()=>{setReveal(null)},[relationshipId]);
  useEffect(()=>{
    if(!reveal)return;
    const timeout=window.setTimeout(()=>setReveal(null),Math.max(0,reveal.expiresAt-Date.now()));
    return()=>window.clearTimeout(timeout);
  },[reveal]);

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      const [nextIdentifiers,nextMismatches,nextBanks,nextInstructions,nextRestrictions,nextReadiness]=await Promise.all([
        can('employee-payroll.identifier.read')?api.identifiers(relationshipId):Promise.resolve([]),
        can('employee-payroll.identity-mismatch.read')?api.mismatches(relationshipId):Promise.resolve([]),
        can('employee-payroll.bank-account.read')?api.bankAccounts(relationshipId):Promise.resolve([]),
        can('employee-payroll.payment-instruction.read')?api.instructions(relationshipId):Promise.resolve([]),
        can('employee-payroll.payment-restriction.read')?api.restrictions(relationshipId):Promise.resolve([]),
        can('employee-payroll.payment-readiness.read')?api.readiness(relationshipId,currencyCode,asOf):Promise.resolve(null)
      ]);
      setIdentifiers(nextIdentifiers);setMismatches(nextMismatches);setBanks(nextBanks);
      setInstructions(nextInstructions);setRestrictions(nextRestrictions);setReadiness(nextReadiness);
    }catch(value){setError((value as Error).message)}
    finally{setLoading(false)}
  },[api,asOf,can,currencyCode,relationshipId]);

  useEffect(()=>{void load()},[load]);

  async function perform(message:string,work:()=>Promise<void>,refresh=true){
    setError('');setSuccess('');
    try{
      await work();
      if(refresh)await load();
      setSuccess(message);
    }catch(value){setError((value as Error).message)}
  }

  function showReveal(label:string,view:RevealView){
    setReveal({label,value:view.value,expiresAt:Date.now()+15_000});
  }

  return <section className="card" aria-labelledby="identity-payment-title">
    <div className="section-heading">
      <div>
        <p className="eyebrow">Employee identity, bank & payment readiness</p>
        <h3 id="identity-payment-title">Identity, bank & payment readiness</h3>
        <small>Masked-by-default sensitive data, governed lifecycle evidence and payment-only readiness.</small>
      </div>
      <button type="button" onClick={()=>void load()} disabled={loading}>Refresh readiness data</button>
    </div>
    {loading&&<p role="status">Loading identity and payment readiness...</p>}
    {error&&<p role="alert" className="error">{error}</p>}
    {success&&<p role="status" className="success">{success}</p>}
    {reveal&&<aside className="configuration-item" aria-label="Sensitive value reveal">
      <strong>{reveal.label}</strong>
      <p><code data-testid="sensitive-reveal-value">{reveal.value}</code></p>
      <p className="warning">Authorized reveal only. This value automatically clears after 15 seconds.</p>
      <button type="button" onClick={()=>setReveal(null)}>Hide sensitive value now</button>
    </aside>}

    <IdentifierSection relationshipId={relationshipId} items={identifiers} can={can}
      onWrite={input=>perform('Payroll identifier version created',()=>api.writeIdentifier(relationshipId,input).then(()=>undefined))}
      onVerify={(item,evidence)=>perform('Payroll identifier verified',()=>api.verifyIdentifier(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onApprove={(item,evidence)=>perform('Payroll identifier approved',()=>api.approveIdentifier(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onReveal={(item,reason)=>perform('Sensitive identifier revealed',async()=>showReveal(`${item.schemeCode} identifier`,await api.revealIdentifier(relationshipId,item.versionId,reason)),false)}/>

    <MismatchSection relationshipId={relationshipId} items={mismatches} can={can}
      onCreate={input=>perform('Identity mismatch recorded',()=>api.createMismatch(relationshipId,input).then(()=>undefined))}
      onResolve={(item,input)=>perform('Identity mismatch resolved at governed source workflow',()=>api.resolveMismatch(relationshipId,item.id,item.versionNo,input).then(()=>undefined))}/>

    <BankSection relationshipId={relationshipId} items={banks} can={can}
      onWrite={input=>perform('Employee bank-account version created',()=>api.writeBankAccount(relationshipId,input).then(()=>undefined))}
      onVerify={(item,evidence)=>perform('Employee bank account verified',()=>api.verifyBank(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onImpact={(item,evidence)=>perform('Bank-account payment impact reviewed',()=>api.reviewBankImpact(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onApprove={(item,evidence)=>perform('Employee bank account approved',()=>api.approveBank(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onSuspend={(item,reason)=>perform('Employee bank account suspended',()=>api.suspendBank(relationshipId,item.versionId,item.versionNo,reason).then(()=>undefined))}
      onReveal={(item,reason)=>perform('Sensitive bank account revealed',async()=>showReveal(`${item.code} bank account`,await api.revealBank(relationshipId,item.versionId,reason)),false)}/>

    <InstructionSection relationshipId={relationshipId} banks={banks} items={instructions} currencyCode={currencyCode} can={can}
      onWrite={input=>perform('Payment instruction version created',()=>api.writeInstruction(relationshipId,input).then(()=>undefined))}
      onImpact={(item,evidence)=>perform('Payment-instruction impact reviewed',()=>api.reviewInstructionImpact(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}
      onApprove={(item,evidence)=>perform('Payment instruction approved',()=>api.approveInstruction(relationshipId,item.versionId,item.versionNo,evidence).then(()=>undefined))}/>

    <RestrictionSection relationshipId={relationshipId} items={restrictions} can={can}
      onCreate={input=>perform('Payment restriction created',()=>api.createRestriction(relationshipId,input).then(()=>undefined))}
      onClear={(item,evidence)=>perform('Payment restriction cleared',()=>api.clearRestriction(relationshipId,item.id,item.versionNo,evidence).then(()=>undefined))}/>

    <ReadinessSection view={readiness} currencyCode={currencyCode} asOf={asOf} canRead={can('employee-payroll.payment-readiness.read')} onRefresh={load}/>
  </section>;
}

function IdentifierSection({items,can,onWrite,onVerify,onApprove,onReveal}:{
  relationshipId:string;items:PayrollIdentifierView[];can:(p:string)=>boolean;
  onWrite:(input:PayrollIdentifierWrite)=>Promise<void>;
  onVerify:(item:PayrollIdentifierView,evidence:string)=>Promise<void>;
  onApprove:(item:PayrollIdentifierView,evidence:string)=>Promise<void>;
  onReveal:(item:PayrollIdentifierView,reason:string)=>Promise<void>;
}){
  return <section aria-labelledby="payroll-identifiers-title">
    <div className="section-heading"><h4 id="payroll-identifiers-title">Secure payroll identifiers</h4><span className="count-badge">{items.length}</span></div>
    {!can('employee-payroll.identifier.read')?<Permission permission="employee-payroll.identifier.read"/>:
      items.length===0?<p className="empty compact">No payroll identifier versions recorded.</p>:
      <div className="configuration-list">{items.map(item=><article className="configuration-item" key={item.versionId}>
        <div className="section-heading"><strong>{item.schemeCode} · {item.maskedValue}</strong><Status value={item.lifecycleStatus}/></div>
        <p>Version {item.versionSequence} · effective {item.effectiveFrom} to {item.effectiveTo??'open'} · source {item.sourceAuthority??'not supplied'}</p>
        {item.verificationEvidenceRef&&<small>Verification: {item.verificationEvidenceRef}</small>}
        {item.approvalEvidenceRef&&<small> · Approval: {item.approvalEvidenceRef}</small>}
        <LifecycleEvidenceActions item={item} canVerify={can('employee-payroll.identifier.verify')} canApprove={can('employee-payroll.identifier.approve')}
          canReveal={can('employee-payroll.identifier.reveal')} onVerify={onVerify} onApprove={onApprove} onReveal={onReveal}/>
      </article>)}</div>}
    {can('employee-payroll.identifier.write')?<IdentifierForm onSubmit={onWrite}/>:<Permission permission="employee-payroll.identifier.write"/>}
  </section>;
}

function LifecycleEvidenceActions({item,canVerify,canApprove,canReveal,onVerify,onApprove,onReveal}:{
  item:PayrollIdentifierView;canVerify:boolean;canApprove:boolean;canReveal:boolean;
  onVerify:(item:PayrollIdentifierView,evidence:string)=>Promise<void>;
  onApprove:(item:PayrollIdentifierView,evidence:string)=>Promise<void>;
  onReveal:(item:PayrollIdentifierView,reason:string)=>Promise<void>;
}){
  const [evidence,setEvidence]=useState('');const [reason,setReason]=useState('');
  return <div className="form-grid">
    {canVerify&&item.lifecycleStatus==='DRAFT'&&<label>Verification evidence<input aria-label={`Verification evidence for ${item.schemeCode}`} value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onVerify(item,evidence)}>Verify identifier</button></label>}
    {canApprove&&item.lifecycleStatus==='VERIFIED'&&<label>Approval evidence<input aria-label={`Approval evidence for ${item.schemeCode}`} value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onApprove(item,evidence)}>Approve identifier</button></label>}
    {canReveal&&<label>Reveal reason<input aria-label={`Reveal reason for ${item.schemeCode}`} value={reason} onChange={e=>setReason(e.target.value)}/><button type="button" disabled={!reason.trim()} onClick={()=>void onReveal(item,reason)}>Reveal identifier</button></label>}
  </div>;
}

function IdentifierForm({onSubmit}:{onSubmit:(input:PayrollIdentifierWrite)=>Promise<void>}){
  const [schemeCode,setSchemeCode]=useState('PAN');const [value,setValue]=useState('');
  const [sourceAuthority,setSourceAuthority]=useState('HR_MASTER');const [sourceReference,setSourceReference]=useState('');
  const [from,setFrom]=useState(today());const [to,setTo]=useState('');
  async function submit(event:FormEvent){event.preventDefault();await onSubmit({
    schemeCode:schemeCode.trim().toUpperCase(),value,sourceAuthority:sourceAuthority||undefined,
    sourceReference:sourceReference||undefined,effectiveFrom:from,effectiveTo:to||undefined
  });setValue('')}
  return <form className="form-grid" aria-label="Create payroll identifier" onSubmit={e=>void submit(e)}>
    <h5>Create identifier version</h5>
    <label>Identifier scheme<input value={schemeCode} onChange={e=>setSchemeCode(e.target.value)}/></label>
    <label>Identifier value<input required autoComplete="off" value={value} onChange={e=>setValue(e.target.value)}/></label>
    <label>Source authority<input value={sourceAuthority} onChange={e=>setSourceAuthority(e.target.value)}/></label>
    <label>Source reference<input value={sourceReference} onChange={e=>setSourceReference(e.target.value)}/></label>
    <label>Effective from<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Effective to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <button type="submit">Create identifier version</button>
  </form>;
}

function MismatchSection({items,can,onCreate,onResolve}:{
  relationshipId:string;items:IdentityMismatchView[];can:(p:string)=>boolean;
  onCreate:(input:IdentityMismatchWrite)=>Promise<void>;
  onResolve:(item:IdentityMismatchView,input:{resolution:'CORRECTED_AT_SOURCE'|'ACCEPTED_VARIANCE'|'FALSE_POSITIVE';reason:string;evidenceRef:string})=>Promise<void>;
}){
  return <section aria-labelledby="identity-mismatches-title">
    <div className="section-heading"><h4 id="identity-mismatches-title">Identity mismatch workflow</h4><span className="count-badge">{items.length}</span></div>
    <p>Payroll records the discrepancy and payment impact; authoritative identity corrections stay with the named source owner.</p>
    {!can('employee-payroll.identity-mismatch.read')?<Permission permission="employee-payroll.identity-mismatch.read"/>:
      items.length===0?<p className="empty compact">No identity mismatch cases.</p>:
      <div className="configuration-list">{items.map(item=><MismatchCard key={item.id} item={item} canResolve={can('employee-payroll.identity-mismatch.resolve')} onResolve={onResolve}/>)}</div>}
    {can('employee-payroll.identity-mismatch.write')?<MismatchForm onSubmit={onCreate}/>:<Permission permission="employee-payroll.identity-mismatch.write"/>}
  </section>;
}

function MismatchCard({item,canResolve,onResolve}:{item:IdentityMismatchView;canResolve:boolean;onResolve:(item:IdentityMismatchView,input:{resolution:'CORRECTED_AT_SOURCE'|'ACCEPTED_VARIANCE'|'FALSE_POSITIVE';reason:string;evidenceRef:string})=>Promise<void>}){
  const [resolution,setResolution]=useState<'CORRECTED_AT_SOURCE'|'ACCEPTED_VARIANCE'|'FALSE_POSITIVE'>('CORRECTED_AT_SOURCE');
  const [reason,setReason]=useState('');const [evidenceRef,setEvidenceRef]=useState('');
  return <article className="configuration-item">
    <div className="section-heading"><strong>{item.affectedField} · {item.classification}</strong><Severity value={item.paymentImpact}/></div>
    <p>{item.sourceKind} · source {item.sourceAuthority??'not supplied'} · reference {item.sourceReference??'not supplied'}</p>
    <p>Correction owner: {item.correctionOwner} · status: {item.status}</p>
    {item.status!=='RESOLVED'&&canResolve&&<form className="form-grid" aria-label={`Resolve mismatch ${item.affectedField}`} onSubmit={e=>{e.preventDefault();void onResolve(item,{resolution,reason,evidenceRef})}}>
      <label>Resolution<select value={resolution} onChange={e=>setResolution(e.target.value as typeof resolution)}><option>CORRECTED_AT_SOURCE</option><option>ACCEPTED_VARIANCE</option><option>FALSE_POSITIVE</option></select></label>
      <label>Resolution reason<input required value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <label>Resolution evidence<input required value={evidenceRef} onChange={e=>setEvidenceRef(e.target.value)}/></label>
      <button type="submit">Resolve mismatch</button>
    </form>}
  </article>;
}

function MismatchForm({onSubmit}:{onSubmit:(input:IdentityMismatchWrite)=>Promise<void>}){
  const [affectedField,setAffectedField]=useState('LEGAL_NAME');const [sourceKind,setSourceKind]=useState('HR_MASTER');
  const [sourceAuthority,setSourceAuthority]=useState('HR_MASTER');const [sourceReference,setSourceReference]=useState('');
  const [authoritativeValue,setAuthoritativeValue]=useState('');const [observedValue,setObservedValue]=useState('');
  const [classification,setClassification]=useState('IDENTITY_VARIANCE');
  const [paymentImpact,setPaymentImpact]=useState<'BLOCKING'|'WARNING'|'INFORMATIONAL'>('BLOCKING');
  const [correctionOwner,setCorrectionOwner]=useState('HR_MASTER');
  async function submit(e:FormEvent){e.preventDefault();await onSubmit({
    affectedField:affectedField.toUpperCase(),sourceKind:sourceKind.toUpperCase(),
    sourceAuthority:sourceAuthority||undefined,sourceReference:sourceReference||undefined,
    authoritativeValue:authoritativeValue||undefined,observedValue:observedValue||undefined,
    classification:classification.toUpperCase(),paymentImpact,correctionOwner
  })}
  return <form className="form-grid" aria-label="Create identity mismatch" onSubmit={e=>void submit(e)}>
    <h5>Record identity mismatch</h5>
    <label>Affected field<input required value={affectedField} onChange={e=>setAffectedField(e.target.value)}/></label>
    <label>Source kind<input required value={sourceKind} onChange={e=>setSourceKind(e.target.value)}/></label>
    <label>Source authority<input value={sourceAuthority} onChange={e=>setSourceAuthority(e.target.value)}/></label>
    <label>Source reference<input value={sourceReference} onChange={e=>setSourceReference(e.target.value)}/></label>
    <label>Authoritative value<input value={authoritativeValue} onChange={e=>setAuthoritativeValue(e.target.value)}/></label>
    <label>Observed value<input value={observedValue} onChange={e=>setObservedValue(e.target.value)}/></label>
    <label>Classification<input required value={classification} onChange={e=>setClassification(e.target.value)}/></label>
    <label>Payment impact<select value={paymentImpact} onChange={e=>setPaymentImpact(e.target.value as typeof paymentImpact)}><option>BLOCKING</option><option>WARNING</option><option>INFORMATIONAL</option></select></label>
    <label>Correction owner<input required value={correctionOwner} onChange={e=>setCorrectionOwner(e.target.value)}/></label>
    <button type="submit">Record identity mismatch</button>
  </form>;
}

function BankSection({items,can,onWrite,onVerify,onImpact,onApprove,onSuspend,onReveal}:{
  relationshipId:string;items:EmployeeBankAccountView[];can:(p:string)=>boolean;
  onWrite:(input:EmployeeBankAccountWrite)=>Promise<void>;
  onVerify:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onImpact:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onApprove:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onSuspend:(item:EmployeeBankAccountView,reason:string)=>Promise<void>;
  onReveal:(item:EmployeeBankAccountView,reason:string)=>Promise<void>;
}){
  return <section aria-labelledby="employee-bank-title">
    <div className="section-heading"><h4 id="employee-bank-title">Employee bank accounts</h4><span className="count-badge">{items.length}</span></div>
    {!can('employee-payroll.bank-account.read')?<Permission permission="employee-payroll.bank-account.read"/>:
      items.length===0?<p className="empty compact">No employee bank-account versions.</p>:
      <div className="configuration-list">{items.map(item=><BankCard key={item.versionId} item={item} can={can} onVerify={onVerify} onImpact={onImpact} onApprove={onApprove} onSuspend={onSuspend} onReveal={onReveal}/>)}</div>}
    {can('employee-payroll.bank-account.write')?<BankForm onSubmit={onWrite}/>:<Permission permission="employee-payroll.bank-account.write"/>}
  </section>;
}

function BankCard({item,can,onVerify,onImpact,onApprove,onSuspend,onReveal}:{
  item:EmployeeBankAccountView;can:(p:string)=>boolean;
  onVerify:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onImpact:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onApprove:(item:EmployeeBankAccountView,evidence:string)=>Promise<void>;
  onSuspend:(item:EmployeeBankAccountView,reason:string)=>Promise<void>;
  onReveal:(item:EmployeeBankAccountView,reason:string)=>Promise<void>;
}){
  const [evidence,setEvidence]=useState('');const [reason,setReason]=useState('');
  return <article className="configuration-item">
    <div className="section-heading"><strong>{item.code} · {item.bankName} · {item.maskedAccountNumber}</strong><Status value={item.lifecycleStatus}/></div>
    <p>{item.currencyCode} · {item.routingCode??'routing not supplied'} · holder {item.maskedAccountHolderName} · effective {item.effectiveFrom} to {item.effectiveTo??'open'}</p>
    <p>Verification: {item.verifiedAt?'complete':'pending'} · impact review: {item.impactReviewedAt?'complete':'pending'} · approval: {item.approvedAt?'complete':'pending'}</p>
    <div className="form-grid">
      {can('employee-payroll.bank-account.verify')&&item.lifecycleStatus==='DRAFT'&&<label>Bank verification evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onVerify(item,evidence)}>Verify bank account</button></label>}
      {can('employee-payroll.bank-account.verify')&&item.supersedesVersionId&&!item.impactReviewedAt&&<label>Payment impact evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onImpact(item,evidence)}>Review bank impact</button></label>}
      {can('employee-payroll.bank-account.approve')&&item.lifecycleStatus==='VERIFIED'&&(!item.supersedesVersionId||item.impactReviewedAt)&&<label>Bank approval evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onApprove(item,evidence)}>Approve bank account</button></label>}
      {can('employee-payroll.bank-account.approve')&&item.lifecycleStatus==='ACTIVE'&&<label>Suspension reason<input value={reason} onChange={e=>setReason(e.target.value)}/><button type="button" disabled={!reason.trim()} onClick={()=>void onSuspend(item,reason)}>Suspend bank account</button></label>}
      {can('employee-payroll.bank-account.reveal')&&<label>Reveal reason<input aria-label={`Bank reveal reason ${item.code}`} value={reason} onChange={e=>setReason(e.target.value)}/><button type="button" disabled={!reason.trim()} onClick={()=>void onReveal(item,reason)}>Reveal bank account</button></label>}
    </div>
  </article>;
}

function BankForm({onSubmit}:{onSubmit:(input:EmployeeBankAccountWrite)=>Promise<void>}){
  const [code,setCode]=useState('PRIMARY');const [bankName,setBankName]=useState('');
  const [branchName,setBranchName]=useState('');const [routingCode,setRoutingCode]=useState('');
  const [holder,setHolder]=useState('');const [currency,setCurrency]=useState('INR');
  const [account,setAccount]=useState('');const [from,setFrom]=useState(today());const [to,setTo]=useState('');
  async function submit(e:FormEvent){e.preventDefault();await onSubmit({
    code:code.toUpperCase(),bankName,branchName:branchName||undefined,routingCode:routingCode||undefined,
    accountHolderName:holder,currencyCode:currency.toUpperCase(),accountNumber:account,effectiveFrom:from,effectiveTo:to||undefined
  });setAccount('')}
  return <form className="form-grid" aria-label="Create employee bank account" onSubmit={e=>void submit(e)}>
    <h5>Create bank-account version</h5>
    <label>Bank account code<input required value={code} onChange={e=>setCode(e.target.value)}/></label>
    <label>Bank name<input required value={bankName} onChange={e=>setBankName(e.target.value)}/></label>
    <label>Branch name<input value={branchName} onChange={e=>setBranchName(e.target.value)}/></label>
    <label>Routing code<input value={routingCode} onChange={e=>setRoutingCode(e.target.value)}/></label>
    <label>Account holder name<input required autoComplete="off" value={holder} onChange={e=>setHolder(e.target.value)}/></label>
    <label>Currency<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value)}/></label>
    <label>Account number<input required autoComplete="off" value={account} onChange={e=>setAccount(e.target.value)}/></label>
    <label>Effective from<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Effective to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <button type="submit">Create bank-account version</button>
  </form>;
}

function InstructionSection({banks,items,currencyCode,can,onWrite,onImpact,onApprove}:{
  relationshipId:string;banks:EmployeeBankAccountView[];items:PaymentInstructionView[];currencyCode:string;can:(p:string)=>boolean;
  onWrite:(input:PaymentInstructionWrite)=>Promise<void>;
  onImpact:(item:PaymentInstructionView,evidence:string)=>Promise<void>;
  onApprove:(item:PaymentInstructionView,evidence:string)=>Promise<void>;
}){
  const approvedBanks=useMemo(()=>banks.filter(item=>item.lifecycleStatus==='ACTIVE'&&item.currencyCode===currencyCode),[banks,currencyCode]);
  return <section aria-labelledby="payment-instructions-title">
    <div className="section-heading"><h4 id="payment-instructions-title">Payment instructions & allocation</h4><span className="count-badge">{items.length}</span></div>
    {!can('employee-payroll.payment-instruction.read')?<Permission permission="employee-payroll.payment-instruction.read"/>:
      items.length===0?<p className="empty compact">No payment-instruction versions.</p>:
      <div className="configuration-list">{items.map(item=><InstructionCard key={item.versionId} item={item} can={can} onImpact={onImpact} onApprove={onApprove}/>)}</div>}
    {can('employee-payroll.payment-instruction.write')?<PaymentInstructionForm banks={approvedBanks} currencyCode={currencyCode} onSubmit={onWrite}/>:<Permission permission="employee-payroll.payment-instruction.write"/>}
  </section>;
}

function InstructionCard({item,can,onImpact,onApprove}:{
  item:PaymentInstructionView;can:(p:string)=>boolean;
  onImpact:(item:PaymentInstructionView,evidence:string)=>Promise<void>;
  onApprove:(item:PaymentInstructionView,evidence:string)=>Promise<void>;
}){
  const [evidence,setEvidence]=useState('');
  return <article className="configuration-item">
    <div className="section-heading"><strong>{item.code} · {item.allocationMode}</strong><Status value={item.lifecycleStatus}/></div>
    <p>{item.currencyCode} · effective {item.effectiveFrom} to {item.effectiveTo??'open'} · {item.lines.length} allocation line(s)</p>
    <ol>{item.lines.map(line=><li key={line.id}>#{line.lineSequence} {line.lineType} · bank {line.employeeBankAccountVersionId.slice(0,8)}… {line.percentage!==null?`${line.percentage}%`:''}{line.fixedAmount!==null?String(line.fixedAmount):''}</li>)}</ol>
    <p>Impact review: {item.impactReviewedAt?'complete':'pending'} · approval: {item.approvedAt?'complete':'pending'}</p>
    {can('employee-payroll.payment-instruction.write')&&item.supersedesVersionId&&!item.impactReviewedAt&&<label>Instruction impact evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onImpact(item,evidence)}>Review instruction impact</button></label>}
    {can('employee-payroll.payment-instruction.approve')&&item.lifecycleStatus==='DRAFT'&&(!item.supersedesVersionId||item.impactReviewedAt)&&<label>Instruction approval evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onApprove(item,evidence)}>Approve payment instruction</button></label>}
  </article>;
}

function PaymentInstructionForm({banks,currencyCode,onSubmit}:{banks:EmployeeBankAccountView[];currencyCode:string;onSubmit:(input:PaymentInstructionWrite)=>Promise<void>}){
  const [code,setCode]=useState('PRIMARY_PAY');const [mode,setMode]=useState<AllocationMode>('PERCENTAGE');
  const [currency,setCurrency]=useState(currencyCode);const [from,setFrom]=useState(today());const [to,setTo]=useState('');
  const [lines,setLines]=useState<PaymentInstructionLineWrite[]>([{lineSequence:1,employeeBankAccountVersionId:'',lineType:'PERCENTAGE',percentage:100}]);
  const [validation,setValidation]=useState<string[]>([]);

  useEffect(()=>setCurrency(currencyCode),[currencyCode]);
  function switchMode(next:AllocationMode){
    setMode(next);setValidation([]);
    setLines(next==='PERCENTAGE'
      ?[{lineSequence:1,employeeBankAccountVersionId:'',lineType:'PERCENTAGE',percentage:100}]
      :[{lineSequence:1,employeeBankAccountVersionId:'',lineType:'FIXED_AMOUNT',fixedAmount:1},
        {lineSequence:2,employeeBankAccountVersionId:'',lineType:'REMAINING_BALANCE'}]);
  }
  function update(index:number,patch:Partial<PaymentInstructionLineWrite>){
    setLines(current=>current.map((line,i)=>i===index?{...line,...patch}:line));
  }
  function add(){
    const lineSequence=lines.length+1;
    setLines(current=>[...current,mode==='PERCENTAGE'
      ?{lineSequence,employeeBankAccountVersionId:'',lineType:'PERCENTAGE',percentage:1}
      :{lineSequence,employeeBankAccountVersionId:'',lineType:'FIXED_AMOUNT',fixedAmount:1}]);
  }
  function remove(index:number){setLines(current=>current.filter((_,i)=>i!==index).map((line,i)=>({...line,lineSequence:i+1})))}
  async function submit(e:FormEvent){
    e.preventDefault();
    const input:PaymentInstructionWrite={
      code:code.toUpperCase(),currencyCode:currency.toUpperCase(),allocationMode:mode,
      effectiveFrom:from,effectiveTo:to||undefined,lines
    };
    const errors=validatePaymentInstructionDraft(input);setValidation(errors);
    if(errors.length)return;
    await onSubmit(input);
  }
  return <form className="form-grid" aria-label="Create payment instruction" onSubmit={e=>void submit(e)}>
    <h5>Create payment-instruction version</h5>
    {banks.length===0&&<p role="alert" className="warning">An ACTIVE approved bank version in {currencyCode} is required before allocation.</p>}
    <label>Instruction code<input required value={code} onChange={e=>setCode(e.target.value)}/></label>
    <label>Allocation mode<select value={mode} onChange={e=>switchMode(e.target.value as AllocationMode)}><option>PERCENTAGE</option><option>FIXED_THEN_REMAINDER</option></select></label>
    <label>Payment currency<input required maxLength={3} value={currency} onChange={e=>setCurrency(e.target.value)}/></label>
    <label>Instruction effective from<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Instruction effective to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <fieldset><legend>Allocation lines</legend>{lines.map((line,index)=><div className="form-grid" key={`${line.lineSequence}-${index}`}>
      <label>Line {line.lineSequence} bank<select aria-label={`Allocation line ${line.lineSequence} bank`} required value={line.employeeBankAccountVersionId} onChange={e=>update(index,{employeeBankAccountVersionId:e.target.value})}><option value="">Select approved bank</option>{banks.map(bank=><option key={bank.versionId} value={bank.versionId}>{bank.code} · {bank.maskedAccountNumber}</option>)}</select></label>
      {mode==='PERCENTAGE'?<label>Percentage<input aria-label={`Allocation line ${line.lineSequence} percentage`} required type="number" step="0.0001" min="0.0001" max="100" value={line.percentage??''} onChange={e=>update(index,{lineType:'PERCENTAGE',percentage:Number(e.target.value),fixedAmount:undefined})}/></label>:
        <label>Line type<select aria-label={`Allocation line ${line.lineSequence} type`} value={line.lineType} onChange={e=>{const type=e.target.value as 'FIXED_AMOUNT'|'REMAINING_BALANCE';update(index,type==='FIXED_AMOUNT'?{lineType:type,fixedAmount:1,percentage:undefined}:{lineType:type,fixedAmount:undefined,percentage:undefined})}}><option>FIXED_AMOUNT</option><option>REMAINING_BALANCE</option></select></label>}
      {mode==='FIXED_THEN_REMAINDER'&&line.lineType==='FIXED_AMOUNT'&&<label>Fixed amount<input aria-label={`Allocation line ${line.lineSequence} fixed amount`} required type="number" step="0.01" min="0.01" value={line.fixedAmount??''} onChange={e=>update(index,{fixedAmount:Number(e.target.value),percentage:undefined})}/></label>}
      <button type="button" onClick={()=>remove(index)} disabled={lines.length===1}>Remove line</button>
    </div>)}</fieldset>
    <button type="button" onClick={add}>Add allocation line</button>
    {validation.length>0&&<ul role="alert" className="error">{validation.map(item=><li key={item}>{item}</li>)}</ul>}
    <button type="submit" disabled={banks.length===0}>Create payment instruction</button>
  </form>;
}

function RestrictionSection({items,can,onCreate,onClear}:{
  relationshipId:string;items:PaymentRestrictionView[];can:(p:string)=>boolean;
  onCreate:(input:{restrictionKind:'FRAUD'|'SECURITY'|'BENEFICIARY';sourceReference:string;reasonCode:string;evidenceRef:string;effectiveFrom:string;effectiveTo?:string})=>Promise<void>;
  onClear:(item:PaymentRestrictionView,evidence:string)=>Promise<void>;
}){
  return <section aria-labelledby="payment-restrictions-title">
    <div className="section-heading"><h4 id="payment-restrictions-title">Payment restrictions</h4><span className="count-badge">{items.length}</span></div>
    <p>These are payment-readiness restrictions only; they are not generic payroll-cycle holds.</p>
    {!can('employee-payroll.payment-restriction.read')?<Permission permission="employee-payroll.payment-restriction.read"/>:
      items.length===0?<p className="empty compact">No payment restrictions.</p>:
      <div className="configuration-list">{items.map(item=><RestrictionCard key={item.id} item={item} canClear={can('employee-payroll.payment-restriction.clear')} onClear={onClear}/>)}</div>}
    {can('employee-payroll.payment-restriction.write')?<RestrictionForm onSubmit={onCreate}/>:<Permission permission="employee-payroll.payment-restriction.write"/>}
  </section>;
}

function RestrictionCard({item,canClear,onClear}:{item:PaymentRestrictionView;canClear:boolean;onClear:(item:PaymentRestrictionView,evidence:string)=>Promise<void>}){
  const [evidence,setEvidence]=useState('');
  return <article className="configuration-item">
    <div className="section-heading"><strong>{item.restrictionKind} · {item.reasonCode}</strong><Status value={item.currentState}/></div>
    <p>Source {item.sourceReference} · effective {item.effectiveFrom} to {item.effectiveTo??'open'} · latest {item.latestEventType}</p>
    {canClear&&item.currentState!=='CLEARED'&&<label>Clearance evidence<input value={evidence} onChange={e=>setEvidence(e.target.value)}/><button type="button" disabled={!evidence.trim()} onClick={()=>void onClear(item,evidence)}>Clear payment restriction</button></label>}
  </article>;
}

function RestrictionForm({onSubmit}:{onSubmit:(input:{restrictionKind:'FRAUD'|'SECURITY'|'BENEFICIARY';sourceReference:string;reasonCode:string;evidenceRef:string;effectiveFrom:string;effectiveTo?:string})=>Promise<void>}){
  const [kind,setKind]=useState<'FRAUD'|'SECURITY'|'BENEFICIARY'>('SECURITY');const [source,setSource]=useState('');
  const [reason,setReason]=useState('SECURITY_REVIEW');const [evidence,setEvidence]=useState('');
  const [from,setFrom]=useState(today());const [to,setTo]=useState('');
  return <form className="form-grid" aria-label="Create payment restriction" onSubmit={e=>{e.preventDefault();void onSubmit({restrictionKind:kind,sourceReference:source,reasonCode:reason.toUpperCase(),evidenceRef:evidence,effectiveFrom:from,effectiveTo:to||undefined})}}>
    <h5>Create payment-only restriction</h5>
    <label>Restriction kind<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option>FRAUD</option><option>SECURITY</option><option>BENEFICIARY</option></select></label>
    <label>Source reference<input required value={source} onChange={e=>setSource(e.target.value)}/></label>
    <label>Reason code<input required value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <label>Evidence reference<input required value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
    <label>Effective from<input required type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Effective to<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    <button type="submit">Create payment restriction</button>
  </form>;
}

function ReadinessSection({view,currencyCode,asOf,canRead,onRefresh}:{view:PaymentReadinessView|null;currencyCode:string;asOf:string;canRead:boolean;onRefresh:()=>Promise<void>}){
  return <section aria-labelledby="payment-readiness-title">
    <div className="section-heading"><h4 id="payment-readiness-title">Payment readiness</h4><button type="button" onClick={()=>void onRefresh()} disabled={!canRead}>Re-evaluate readiness</button></div>
    {!canRead?<Permission permission="employee-payroll.payment-readiness.read"/>:
      !view?<p className="empty compact">No readiness result loaded for {currencyCode} on {asOf}.</p>:
      <div className="configuration-item">
        <div className="section-heading"><strong>{view.currencyCode} · {view.asOf}</strong><span className={view.ready?'status-badge approved':'status-badge rejected'}>{view.ready?'READY':'NOT READY'}</span></div>
        {view.findings.length===0?<p>No payment-readiness findings.</p>:<ul aria-label="Payment readiness findings">{view.findings.map((finding,index)=><li key={`${finding.code}-${index}`}><Severity value={finding.severity}/><strong>{finding.code}</strong> — {finding.detail}</li>)}</ul>}
      </div>}
  </section>;
}

function Status({value}:{value:string}){return <span className="status-badge">{value.replaceAll('_',' ')}</span>}
function Severity({value}:{value:string}){return <span className={`status-badge ${value==='BLOCKING'||value==='BLOCKER'?'rejected':value==='WARNING'?'draft':'approved'}`}>{value}</span>}
function Permission({permission}:{permission:string}){return <p className="empty compact">Permission required: <code>{permission}</code></p>}
