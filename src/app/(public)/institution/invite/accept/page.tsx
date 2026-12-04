import InstitutionInvitationAcceptance from "@/components/institution/InstitutionInvitationAcceptance";
export default async function AcceptInstitutionInvitation({searchParams}:{searchParams:Promise<{token?:string}>}){
 const params=await searchParams;
 return <InstitutionInvitationAcceptance token={params.token??""}/>;
}
