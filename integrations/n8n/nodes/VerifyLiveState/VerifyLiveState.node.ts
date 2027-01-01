import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type { IExecuteFunctions, IDataObject, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { ContractError, endpoint, plan, responseError, validate } from './contract';
export class VerifyLiveState implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Verify Live State', name: 'verifyLiveState', icon: { light: 'file:verify.svg', dark: 'file:verify-dark.svg' }, usableAsTool: undefined, subtitle: '={{$parameter.operation}}',
    group: ['transform'], version: 1, description: 'Check an explicit expectation against a public HTTPS page or JSON endpoint',
    defaults: { name: 'Verify Live State' }, inputs: [NodeConnectionTypes.Main], outputs: [NodeConnectionTypes.Main],
    properties: [
      { displayName: 'Public HTTPS URL', name: 'url', type: 'string', default: '', required: true, placeholder: 'https://example.com/', description: 'Public page or JSON endpoint. No credentials, query strings or fragments.' },
      { displayName: 'Operation', name: 'operation', noDataExpression: true, type: 'options', options: [{ name: 'Text Contains', value: 'text', action: 'Check public text' }, { name: 'JSON Pointer Equals', value: 'json', action: 'Check public JSON value' }], default: 'text' },
      { displayName: 'JSON Pointer', name: 'pointer', type: 'string', required: true, default: '/release', displayOptions: { show: { operation: ['json'] } }, description: 'RFC 6901 pointer, or empty string for a root scalar' },
      { displayName: 'Expected Text or JSON Scalar', name: 'expected', type: 'string', default: '', required: true, description: 'Literal text, or JSON-encoded string, safe integer or Boolean for JSON Pointer Equals' },
    ],
  };
  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const result: INodeExecutionData[] = [];
    const items = this.getInputData();
    for (let i = 0; i < items.length; i++) {
      try {
        const mode = this.getNodeParameter('operation', i) as string;
        const request = plan(this.getNodeParameter('url', i) as string, mode, this.getNodeParameter('expected', i) as string, mode === 'json' ? this.getNodeParameter('pointer', i) as string : '');
        if (request instanceof ContractError) throw new NodeOperationError(this.getNode(), request.message);
        let reply: { statusCode: number; body: unknown };
        try { reply = await this.helpers.httpRequest({ method: 'POST', url: endpoint, body: request, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, json: true, timeout: 12000, disableFollowRedirect: true, returnFullResponse: true, ignoreHttpStatusErrors: true }); }
        catch { throw new NodeOperationError(this.getNode(), 'Verify request failed or timed out. No confirmation or automatic retry.'); }
        if (reply.statusCode !== 200) throw responseError(reply.statusCode);
        const verified = validate(reply.body, request);
        if (verified instanceof ContractError) throw new NodeOperationError(this.getNode(), verified.message);
        const json = verified as IDataObject;
        result.push({ json, pairedItem: { item: i } });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Verify request did not complete.';
        // Deliberately stop the node; no success or fabricated verdict on errors.
        throw new NodeOperationError(this.getNode(), message, { itemIndex: i });
      }
    }
    return [result];
  }
}
