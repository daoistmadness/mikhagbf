import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { buildReadinessReport } from '../../lib/services/readiness-service';
export const Route=createFileRoute('/api/readiness')({server:{handlers:{GET:async({request})=>{const auth=await authenticateRequest(request);if(auth instanceof Response)return auth;try{return apiOk(await buildReadinessReport(auth.db,auth.user.id));}catch(error){console.error('[readiness] request failed',error);return apiError(500,'INTERNAL_ERROR','Readiness report failed.');}}}}});
