import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContactController } from './contact.controller';
import { ContactService, oneLine } from './contact.service';

const config = (to?: string) => ({ get: () => to }) as unknown as ConfigService<never, true>;
const input = { name: 'Awa\r\nBcc: pirate@x.test', contact: 'awa@exemple.bj', topic: 'question' as const, message: 'Bonjour, j’ai une question sur mon trajet.' };

describe('ContactService', () => {
  it('envoie à la boîte de l’exploitant, sans mention de désinscription, et sans saut de ligne dans l’objet', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    await new ContactService({ send } as never, config('contact@yenawa.bj')).send(input);
    const [to, subject, text, , opts] = send.mock.calls[0];
    expect(to).toBe('contact@yenawa.bj');
    expect(subject).toBe('[Contact Question] Awa Bcc: pirate@x.test');
    expect(subject).not.toMatch(/[\r\n]/);
    expect(text).toContain('Joindre : awa@exemple.bj');
    expect(text).toContain('Bonjour, j’ai une question');
    expect(opts).toEqual({ unsubscribeFooter: false });
  });

  it('répond 503 quand aucune boîte de contact n’est configurée', async () => {
    const send = jest.fn();
    await expect(new ContactService({ send } as never, config(undefined)).send(input)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(send).not.toHaveBeenCalled();
  });

  it('oneLine borne et aplatit', () => {
    expect(oneLine('a\nb\tc', 10)).toBe('a b c');
    expect(oneLine('x'.repeat(500), 80).length).toBe(80);
  });
});

describe('ContactController', () => {
  it('un robot qui remplit le champ piège reçoit un succès sans aucun envoi', async () => {
    const send = jest.fn();
    const c = new ContactController({ send } as never);
    expect(await c.send({ ...input, website: 'http://spam.test' } as never)).toEqual({ sent: true });
    expect(send).not.toHaveBeenCalled();
    expect(await c.send(input as never)).toEqual({ sent: true });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
