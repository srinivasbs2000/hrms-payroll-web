import {employeePayrollRequest} from './employee-payroll-api';

export interface EvidenceRequest{evidenceRef:string}
export interface RevealView{
  identityId:string;versionId:string;kind:string;value:string;
  effectiveFrom:string;effectiveTo:string|null;
}
export interface PayrollIdentifierWrite{
  identityId?:string;schemeCode:string;value:string;sourceAuthority?:string;
  sourceReference?:string;effectiveFrom:string;effectiveTo?:string;
}
export interface PayrollIdentifierView{
  identityId:string;payrollRelationshipId:string;schemeCode:string;identityStatus:string;
  versionId:string;versionSequence:number;versionNo:number;maskedValue:string;
  sourceAuthority:string|null;sourceReference:string|null;effectiveFrom:string;
  effectiveTo:string|null;lifecycleStatus:string;verificationEvidenceRef:string|null;
  verifiedAt:string|null;verifiedBy:string|null;approvedAt:string|null;
  approvedBy:string|null;approvalEvidenceRef:string|null;supersedesVersionId:string|null;
}
export interface IdentityMismatchWrite{
  affectedField:string;sourceKind:string;sourceAuthority?:string;sourceReference?:string;
  authoritativeValue?:string;observedValue?:string;classification:string;
  paymentImpact:'BLOCKING'|'WARNING'|'INFORMATIONAL';correctionOwner:string;
}
export interface IdentityMismatchResolve{
  resolution:'CORRECTED_AT_SOURCE'|'ACCEPTED_VARIANCE'|'FALSE_POSITIVE';
  reason:string;evidenceRef:string;
}
export interface IdentityMismatchView{
  id:string;payrollRelationshipId:string;versionNo:number;affectedField:string;
  sourceKind:string;sourceAuthority:string|null;sourceReference:string|null;
  classification:string;paymentImpact:'BLOCKING'|'WARNING'|'INFORMATIONAL';
  correctionOwner:string;status:string;detectedAt:string;resolvedAt:string|null;
  resolvedBy:string|null;
}
export interface EmployeeBankAccountWrite{
  identityId?:string;code:string;bankName:string;branchName?:string;routingCode?:string;
  accountHolderName:string;currencyCode:string;accountNumber:string;
  effectiveFrom:string;effectiveTo?:string;
}
export interface EmployeeBankAccountView{
  identityId:string;payrollRelationshipId:string;code:string;identityStatus:string;
  versionId:string;versionSequence:number;versionNo:number;bankName:string;
  branchName:string|null;routingCode:string|null;maskedAccountHolderName:string;
  currencyCode:string;maskedAccountNumber:string;effectiveFrom:string;
  effectiveTo:string|null;lifecycleStatus:string;verificationEvidenceRef:string|null;
  verifiedAt:string|null;verifiedBy:string|null;impactReviewedAt:string|null;
  impactReviewedBy:string|null;impactReviewEvidenceRef:string|null;
  approvedAt:string|null;approvedBy:string|null;approvalEvidenceRef:string|null;
  suspendedAt:string|null;suspendedBy:string|null;suspensionReason:string|null;
  supersedesVersionId:string|null;
}
export type AllocationMode='PERCENTAGE'|'FIXED_THEN_REMAINDER';
export type PaymentInstructionLineType='PERCENTAGE'|'FIXED_AMOUNT'|'REMAINING_BALANCE';
export interface PaymentInstructionLineWrite{
  lineSequence:number;employeeBankAccountVersionId:string;
  lineType:PaymentInstructionLineType;percentage?:number;fixedAmount?:number;
}
export interface PaymentInstructionWrite{
  identityId?:string;code:string;currencyCode:string;allocationMode:AllocationMode;
  effectiveFrom:string;effectiveTo?:string;lines:PaymentInstructionLineWrite[];
}
export interface PaymentInstructionLineView{
  id:string;lineSequence:number;employeeBankAccountVersionId:string;
  lineType:PaymentInstructionLineType;percentage:number|null;fixedAmount:number|null;
}
export interface PaymentInstructionView{
  identityId:string;payrollRelationshipId:string;code:string;identityStatus:string;
  versionId:string;versionSequence:number;versionNo:number;currencyCode:string;
  allocationMode:AllocationMode;effectiveFrom:string;effectiveTo:string|null;
  lifecycleStatus:string;impactReviewedAt:string|null;impactReviewedBy:string|null;
  impactReviewEvidenceRef:string|null;approvedAt:string|null;approvedBy:string|null;
  approvalEvidenceRef:string|null;supersedesVersionId:string|null;
  lines:PaymentInstructionLineView[];
}
export interface PaymentRestrictionWrite{
  restrictionKind:'FRAUD'|'SECURITY'|'BENEFICIARY';sourceReference:string;
  reasonCode:string;evidenceRef:string;effectiveFrom:string;effectiveTo?:string;
}
export interface PaymentRestrictionView{
  id:string;payrollRelationshipId:string;versionNo:number;
  restrictionKind:'FRAUD'|'SECURITY'|'BENEFICIARY';sourceReference:string;
  reasonCode:string;effectiveFrom:string;effectiveTo:string|null;currentState:string;
  createdAt:string;createdBy:string;latestEventType:string;latestEventAt:string;
  latestEventActor:string;
}
export interface PaymentReadinessFinding{
  severity:'BLOCKER'|'WARNING'|string;code:string;detail:string;
}
export interface PaymentReadinessView{
  payrollRelationshipId:string;currencyCode:string;asOf:string;ready:boolean;
  findings:PaymentReadinessFinding[];
}

export interface EmployeeIdentityPaymentApi{
  identifiers(relationshipId:string):Promise<PayrollIdentifierView[]>;
  writeIdentifier(relationshipId:string,input:PayrollIdentifierWrite):Promise<PayrollIdentifierView>;
  verifyIdentifier(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<PayrollIdentifierView>;
  approveIdentifier(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<PayrollIdentifierView>;
  revealIdentifier(relationshipId:string,versionId:string,reason:string):Promise<RevealView>;

  mismatches(relationshipId:string):Promise<IdentityMismatchView[]>;
  createMismatch(relationshipId:string,input:IdentityMismatchWrite):Promise<IdentityMismatchView>;
  resolveMismatch(relationshipId:string,caseId:string,versionNo:number,input:IdentityMismatchResolve):Promise<IdentityMismatchView>;

  bankAccounts(relationshipId:string):Promise<EmployeeBankAccountView[]>;
  writeBankAccount(relationshipId:string,input:EmployeeBankAccountWrite):Promise<EmployeeBankAccountView>;
  verifyBank(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<EmployeeBankAccountView>;
  reviewBankImpact(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<EmployeeBankAccountView>;
  approveBank(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<EmployeeBankAccountView>;
  suspendBank(relationshipId:string,versionId:string,versionNo:number,reason:string):Promise<EmployeeBankAccountView>;
  revealBank(relationshipId:string,versionId:string,reason:string):Promise<RevealView>;

  instructions(relationshipId:string):Promise<PaymentInstructionView[]>;
  writeInstruction(relationshipId:string,input:PaymentInstructionWrite):Promise<PaymentInstructionView>;
  reviewInstructionImpact(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<PaymentInstructionView>;
  approveInstruction(relationshipId:string,versionId:string,versionNo:number,evidenceRef:string):Promise<PaymentInstructionView>;

  restrictions(relationshipId:string):Promise<PaymentRestrictionView[]>;
  createRestriction(relationshipId:string,input:PaymentRestrictionWrite):Promise<PaymentRestrictionView>;
  clearRestriction(relationshipId:string,restrictionId:string,versionNo:number,evidenceRef:string):Promise<PaymentRestrictionView>;

  readiness(relationshipId:string,currencyCode:string,asOf:string):Promise<PaymentReadinessView>;
}

function post<T>(path:string,body:unknown,versionNo?:number):Promise<T>{
  const headers:Record<string,string>={};
  if(versionNo!==undefined)headers['If-Match']=String(versionNo);
  return employeePayrollRequest<T>(path,{method:'POST',headers,body:JSON.stringify(body)});
}

export const httpEmployeeIdentityPaymentApi:EmployeeIdentityPaymentApi={
  identifiers:id=>employeePayrollRequest(`/payroll-relationships/${id}/identifiers`),
  writeIdentifier:(id,input)=>post(`/payroll-relationships/${id}/identifiers`,input),
  verifyIdentifier:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/identifiers/${versionId}/verify`,{evidenceRef},versionNo),
  approveIdentifier:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/identifiers/${versionId}/approve`,{evidenceRef},versionNo),
  revealIdentifier:(id,versionId,reason)=>post(
    `/payroll-relationships/${id}/identifiers/${versionId}/reveal`,{reason}),

  mismatches:id=>employeePayrollRequest(`/payroll-relationships/${id}/identity-mismatches`),
  createMismatch:(id,input)=>post(`/payroll-relationships/${id}/identity-mismatches`,input),
  resolveMismatch:(id,caseId,versionNo,input)=>post(
    `/payroll-relationships/${id}/identity-mismatches/${caseId}/resolve`,input,versionNo),

  bankAccounts:id=>employeePayrollRequest(`/payroll-relationships/${id}/bank-accounts`),
  writeBankAccount:(id,input)=>post(`/payroll-relationships/${id}/bank-accounts`,input),
  verifyBank:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/bank-accounts/${versionId}/verify`,{evidenceRef},versionNo),
  reviewBankImpact:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/bank-accounts/${versionId}/impact-review`,{evidenceRef},versionNo),
  approveBank:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/bank-accounts/${versionId}/approve`,{evidenceRef},versionNo),
  suspendBank:(id,versionId,versionNo,reason)=>post(
    `/payroll-relationships/${id}/bank-accounts/${versionId}/suspend`,{reason},versionNo),
  revealBank:(id,versionId,reason)=>post(
    `/payroll-relationships/${id}/bank-accounts/${versionId}/reveal`,{reason}),

  instructions:id=>employeePayrollRequest(`/payroll-relationships/${id}/payment-instructions`),
  writeInstruction:(id,input)=>post(`/payroll-relationships/${id}/payment-instructions`,input),
  reviewInstructionImpact:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/payment-instructions/${versionId}/impact-review`,{evidenceRef},versionNo),
  approveInstruction:(id,versionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/payment-instructions/${versionId}/approve`,{evidenceRef},versionNo),

  restrictions:id=>employeePayrollRequest(`/payroll-relationships/${id}/payment-restrictions`),
  createRestriction:(id,input)=>post(`/payroll-relationships/${id}/payment-restrictions`,input),
  clearRestriction:(id,restrictionId,versionNo,evidenceRef)=>post(
    `/payroll-relationships/${id}/payment-restrictions/${restrictionId}/clear`,{evidenceRef},versionNo),

  readiness:(id,currencyCode,asOf)=>employeePayrollRequest(
    `/payroll-relationships/${id}/payment-readiness?currencyCode=${encodeURIComponent(currencyCode)}&asOf=${encodeURIComponent(asOf)}`)
};

export function validatePaymentInstructionDraft(input:PaymentInstructionWrite):string[]{
  const errors:string[]=[];
  if(!input.code.trim())errors.push('Instruction code is required.');
  if(!/^[A-Z]{3}$/.test(input.currencyCode.trim().toUpperCase()))errors.push('Currency must be a three-letter ISO code.');
  if(input.lines.length===0)errors.push('At least one allocation line is required.');
  const sequences=new Set(input.lines.map(line=>line.lineSequence));
  if(sequences.size!==input.lines.length)errors.push('Allocation line sequences must be unique.');
  if(input.lines.some(line=>!line.employeeBankAccountVersionId))errors.push('Every allocation line must select a bank version.');

  if(input.allocationMode==='PERCENTAGE'){
    if(input.lines.some(line=>line.lineType!=='PERCENTAGE'))errors.push('Percentage mode allows percentage lines only.');
    const total=input.lines.reduce((sum,line)=>sum+(line.percentage??0),0);
    if(Math.abs(total-100)>0.000001)errors.push('Percentage allocation must total exactly 100%.');
    if(input.lines.some(line=>(line.percentage??0)<=0||(line.percentage??0)>100||line.fixedAmount!==undefined)){
      errors.push('Each percentage line must be in (0,100] and cannot include a fixed amount.');
    }
  }else{
    const fixed=input.lines.filter(line=>line.lineType==='FIXED_AMOUNT');
    const remainder=input.lines.filter(line=>line.lineType==='REMAINING_BALANCE');
    const percentages=input.lines.filter(line=>line.lineType==='PERCENTAGE');
    if(fixed.length<1||remainder.length!==1||percentages.length!==0||fixed.length+remainder.length!==input.lines.length){
      errors.push('Fixed-then-remainder requires one or more fixed lines and exactly one remaining-balance line.');
    }
    if(fixed.some(line=>(line.fixedAmount??0)<=0||line.percentage!==undefined)){
      errors.push('Every fixed line must contain a positive fixed amount and no percentage.');
    }
    if(remainder.some(line=>line.fixedAmount!==undefined||line.percentage!==undefined)){
      errors.push('The remaining-balance line cannot contain a percentage or fixed amount.');
    }
  }
  return errors;
}
