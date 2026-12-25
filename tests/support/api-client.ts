import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import { CARDS, newPassBody } from './data';

export interface Application {
  id: number;
  reference: string;
  status: string;
  feeTotal: number;
  passId: number | null;
  payments: { kind: string; amount: number; cardLast4: string }[];
  events: { actor: string; action: string; note: string | null }[];
}

/**
 * A signed-in API user. UI tests use it to reach a starting point quickly,
 * and API tests use `get` and `post` to look at raw responses.
 */
export class ApiClient {
  constructor(private readonly request: APIRequestContext) {}

  get(path: string): Promise<APIResponse> {
    return this.request.get(`/api${path}`);
  }

  post(path: string, data: object = {}): Promise<APIResponse> {
    return this.request.post(`/api${path}`, { data });
  }

  private async mustPost(path: string, data?: object): Promise<Application> {
    const response = await this.post(path, data);
    await expect(response, `POST ${path}: ${await response.text()}`).toBeOK();
    return (await response.json()) as Application;
  }

  apply(body: object = newPassBody()): Promise<Application> {
    return this.mustPost('/applications', body);
  }

  pay(id: number): Promise<Application> {
    return this.mustPost(`/applications/${id}/pay`, { card: CARDS.accepted });
  }

  async applyAndPay(body?: object): Promise<Application> {
    return this.pay((await this.apply(body)).id);
  }

  decide(id: number, decision: 'approve' | 'reject' | 'return', note?: string): Promise<Application> {
    return this.mustPost(`/applications/${id}/decision`, { decision, note });
  }
}
