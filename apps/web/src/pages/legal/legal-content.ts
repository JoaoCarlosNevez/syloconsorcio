// Termos de Uso e Política de Privacidade do SyloCRM (LGPD).
//
// Texto-base escrito a partir de como o sistema funciona hoje (ver a nota
// "LGPD — adequações"). NÃO é parecer jurídico: precisa passar por um
// advogado/DPO antes de valer como versão final. Os dados da empresa e do
// encarregado ficam em LEGAL_ENTITY — enquanto não informados, a página
// mostra "a informar".

export const LEGAL_UPDATED_AT = '20 de dezembro de 2026'

/** Quem é a Sylo no papel — preencher antes de publicar em produção. */
export const LEGAL_ENTITY: {
  name: string
  cnpj: string | null
  address: string | null
  privacyEmail: string | null
  dpoName: string | null
} = {
  name: 'SyloCRM',
  cnpj: null,
  address: null,
  privacyEmail: null,
  dpoName: null,
}

export const NOT_INFORMED = 'a informar'

export interface LegalSection {
  title: string
  paragraphs?: string[]
  items?: string[]
}

export interface LegalDocument {
  slug: 'termos' | 'privacidade'
  title: string
  intro: string
  sections: LegalSection[]
}

const entity = LEGAL_ENTITY.name
const contact = LEGAL_ENTITY.privacyEmail ?? NOT_INFORMED

export const TERMS_OF_USE: LegalDocument = {
  slug: 'termos',
  title: 'Termos de Uso',
  intro: `Estes Termos regulam o uso do ${entity}, um sistema de gestão de clientes (CRM) para representações de consórcio. Ao entrar no sistema, você concorda com eles.`,
  sections: [
    {
      title: '1. Quem usa o sistema',
      paragraphs: [
        'O acesso é liberado pela Sylo para a empresa contratante (Representação, Master ou Diretoria), que cadastra a própria equipe: Dono, Supervisor, Administrativo e Vendedor.',
        'Cada pessoa recebe um login individual. Não compartilhe sua senha: tudo o que for feito com o seu login fica registrado no seu nome.',
      ],
    },
    {
      title: '2. Para que o sistema serve',
      items: [
        'Cadastrar e acompanhar clientes e oportunidades de venda de consórcio (funis Comercial, ADM e Pós-venda).',
        'Montar propostas e simulações e compartilhá-las com o cliente.',
        'Organizar tarefas, conversas internas, metas, comissões e o ranking da equipe.',
        'Preencher a ficha de adesão e enviá-la à administradora do consórcio.',
      ],
    },
    {
      title: '3. Responsabilidades da empresa contratante e da equipe',
      items: [
        'Cadastrar só dados de clientes que tenham uma razão legítima para estar no sistema (uma negociação, uma venda ou um contrato em andamento).',
        'Informar ao cliente que os dados dele são tratados no sistema, conforme a Política de Privacidade.',
        'Não enviar CPF, documentos ou dados sensíveis pelo chat interno ou por aplicativos de mensagem: use a ficha e a área de documentos do cliente.',
        'Manter atualizada a lista de quem tem acesso e desativar quem sair da equipe.',
        'Não usar o sistema para spam, fraude ou qualquer finalidade ilegal.',
      ],
    },
    {
      title: '4. Papéis na proteção de dados (LGPD)',
      paragraphs: [
        'A empresa contratante é a controladora dos dados dos clientes dela: ela decide o que cadastrar e para quê.',
        'A Sylo é a operadora: guarda e processa esses dados só para fazer o sistema funcionar, seguindo as instruções da contratante e a Política de Privacidade.',
      ],
    },
    {
      title: '5. Disponibilidade e mudanças',
      paragraphs: [
        'Trabalhamos para manter o sistema no ar e seguro, mas podem acontecer paradas para manutenção ou por falhas de terceiros (hospedagem, e-mail).',
        'O sistema pode ganhar, mudar ou perder funcionalidades. Mudanças importantes nestes Termos serão avisadas no próprio sistema.',
      ],
    },
    {
      title: '6. Suspensão do acesso',
      paragraphs: [
        'A empresa contratante pode desativar o acesso de qualquer membro da equipe. A Sylo pode suspender um acesso usado em desacordo com estes Termos ou com a lei.',
      ],
    },
    {
      title: '7. Contato',
      paragraphs: [`Dúvidas sobre estes Termos: ${contact}.`],
    },
  ],
}

export const PRIVACY_POLICY: LegalDocument = {
  slug: 'privacidade',
  title: 'Política de Privacidade',
  intro: `Esta Política explica quais dados pessoais o ${entity} trata, por quê, com quem eles são compartilhados e como exercer seus direitos, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).`,
  sections: [
    {
      title: '1. Quem trata os dados',
      paragraphs: [
        'Dados dos clientes: a controladora é a empresa de consórcio que usa o sistema (a Representação). A Sylo atua como operadora.',
        'Dados de quem usa o sistema (equipe): a Sylo é a controladora, para dar acesso e manter a conta.',
        `Responsável: ${entity}${LEGAL_ENTITY.cnpj ? `, CNPJ ${LEGAL_ENTITY.cnpj}` : ''}. Encarregado (DPO): ${LEGAL_ENTITY.dpoName ?? NOT_INFORMED}. Contato: ${contact}.`,
      ],
    },
    {
      title: '2. Quais dados',
      items: [
        'Do cliente: nome, telefone, e-mail, CPF, profissão, renda, estado civil, endereço, dados da cota e da proposta, documentos enviados (RG, CNH, comprovantes) e o histórico do atendimento.',
        'Da equipe: nome, e-mail, foto de perfil, papel na empresa, metas, vendas, comissões e registros de uso (o que cada um fez e quando).',
        'Técnicos: endereço IP e dados do navegador, para segurança e para evitar abusos.',
      ],
    },
    {
      title: '3. Para que e com qual base legal',
      items: [
        'Atender o cliente, montar a proposta e fazer a adesão ao consórcio: execução de contrato e procedimentos preliminares (art. 7º, V).',
        'Acompanhar oportunidades e o histórico do atendimento: legítimo interesse da empresa contratante (art. 7º, IX).',
        'Cumprir obrigações legais e regulatórias e guardar comprovantes da venda: obrigação legal (art. 7º, II).',
        'Contas da equipe, segurança e registros de acesso: execução de contrato e legítimo interesse.',
      ],
    },
    {
      title: '4. Com quem compartilhamos',
      paragraphs: ['Não vendemos dados. Compartilhamos só o necessário para o sistema funcionar:'],
      items: [
        'Administradora do consórcio: recebe a ficha de adesão e os documentos do cliente, quando a equipe envia a ficha.',
        'Supabase: banco de dados, arquivos e login.',
        'Vercel: hospedagem do site.',
        'Contabo: servidor da API.',
        'Resend: envio de e-mails (como a ficha de adesão).',
        'Google: agenda, apenas para quem conectar a própria conta.',
      ],
    },
    {
      title: '5. Transferência internacional',
      paragraphs: [
        'Alguns desses fornecedores podem guardar dados fora do Brasil. Nesses casos, exigimos garantias de proteção compatíveis com a LGPD (art. 33).',
      ],
    },
    {
      title: '6. Como protegemos',
      items: [
        'Tudo trafega com criptografia (HTTPS) e os dados ficam criptografados em repouso.',
        'O CPF do cliente é guardado criptografado e aparece mascarado na tela até alguém pedir para ver.',
        'Documentos do cliente ficam em área privada e só abrem por link temporário para quem tem acesso ao cliente.',
        'Cada pessoa só vê os dados que o papel dela permite, e as ações ficam registradas no histórico.',
      ],
    },
    {
      title: '7. Por quanto tempo guardamos',
      paragraphs: [
        'Os dados ficam guardados enquanto a empresa contratante usar o sistema e pelo tempo exigido por lei para comprovar a venda e o contrato de consórcio. Depois disso, são apagados ou anonimizados.',
      ],
    },
    {
      title: '8. Seus direitos',
      paragraphs: ['Você pode pedir, a qualquer momento:'],
      items: [
        'Confirmação de que tratamos seus dados e acesso a eles.',
        'Correção de dados incompletos ou errados.',
        'Anonimização, bloqueio ou eliminação de dados desnecessários.',
        'Portabilidade dos dados.',
        'Informação sobre com quem compartilhamos.',
        'Revisão de decisões e revogação do consentimento, quando ele for a base legal.',
      ],
    },
    {
      title: '9. Como fazer um pedido',
      paragraphs: [
        'Se você é cliente de uma representação, fale primeiro com ela (a controladora). Você também pode escrever para o contato abaixo, e nós encaminhamos.',
        `Contato de privacidade: ${contact}. Respondemos em até 15 dias.`,
        'Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',
      ],
    },
    {
      title: '10. Incidentes',
      paragraphs: [
        'Se houver um incidente de segurança com risco para você, avisaremos a empresa contratante, a ANPD e os titulares afetados, conforme a lei.',
      ],
    },
    {
      title: '11. Mudanças nesta Política',
      paragraphs: [
        'Esta Política pode mudar. A data da última atualização fica no topo da página, e mudanças importantes serão avisadas no sistema.',
      ],
    },
  ],
}

export const LEGAL_DOCUMENTS = { termos: TERMS_OF_USE, privacidade: PRIVACY_POLICY } as const
