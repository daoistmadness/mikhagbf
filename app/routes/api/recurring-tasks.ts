import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { getRecurringTasks } from '../../lib/services/recurring-tasks';

const frequency = z.enum(['daily','weekly','monthly','all']);
export const Route=createFileRoute('/api/recurring-tasks')({server:{handlers:{GET:async({request})=>{const auth=await authenticateRequest(request);if(auth instanceof Response)return auth;const url=new URL(request.url);const parsed=frequency.safeParse(url.searchParams.get('frequency')??'all');if(!parsed.success)return apiError(400,'VALIDATION_ERROR','Invalid frequency.');try{return apiOk({data:await getRecurringTasks(auth.db,{userId:auth.user.id,frequency:parsed.data,periodKey:url.searchParams.get('period_key')??undefined,includeDisabled:['1','true','yes'].includes(url.searchParams.get('include_disabled')??'')})});}catch(error){console.error('[recurring-tasks] request failed',error);return apiError(500,'INTERNAL_ERROR','Recurring task request failed.');}}}}});
