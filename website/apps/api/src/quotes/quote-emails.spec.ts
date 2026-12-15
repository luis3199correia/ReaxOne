import { quoteAdminEmail, quoteCustomerEmail } from './quote-emails';

const quote = {
  entityType: 'SCHOOL',
  entityName: 'Escola Exemplo',
  nif: '500000000',
  contactName: 'Ana',
  email: 'ana@example.com',
  phone: null,
  quantity: 60,
  message: 'Para a turma do 5.º ano',
  handDelivery: true,
  locale: 'pt',
};

describe('quoteAdminEmail', () => {
  it('summarises the request in the subject, including hand delivery', () => {
    expect(quoteAdminEmail(quote).subject).toBe('[Orçamento] Escola · Escola Exemplo · 60 bolas · entrega em mão');
  });

  it('escapes customer text in the body', () => {
    const { html } = quoteAdminEmail({ ...quote, entityName: '<script>x</script>', message: 'a & b' });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a &amp; b');
  });

  it('keeps the subject on one line', () => {
    expect(quoteAdminEmail({ ...quote, entityName: 'A\r\nBcc: x@y.z' }).subject).not.toMatch(/[\r\n]/);
  });
});

describe('quoteCustomerEmail', () => {
  it('promises the pro-forma within 48 hours in Portuguese', () => {
    const email = quoteCustomerEmail(quote);
    expect(email.subject).toContain('orçamento');
    expect(email.html).toContain('até 48 h');
  });

  it('answers in English when the form was in English', () => {
    expect(quoteCustomerEmail({ ...quote, locale: 'en' }).html).toContain('within 48 hours');
  });
});
