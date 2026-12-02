import "server-only";
import { cert,getApps,initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
function getAdminApp(){const projectId=process.env.FIREBASE_ADMIN_PROJECT_ID,clientEmail=process.env.FIREBASE_ADMIN_CLIENT_EMAIL,privateKey=process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g,"\n");if(!projectId||!clientEmail||!privateKey)throw new Error("Firebase Admin server credentials are incomplete.");return getApps().find(a=>a.name==="ssa-admin")??initializeApp({credential:cert({projectId,clientEmail,privateKey}),projectId},"ssa-admin")}
export async function verifyFirebaseIdToken(token:string){if(!token)throw new Error("Missing Firebase ID token.");return getAuth(getAdminApp()).verifyIdToken(token,true)}
