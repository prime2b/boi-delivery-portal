import { Link } from 'react-router-dom';
import AuthLayout from './AuthLayout';

export const CONTROLADORA = {
  razao: 'Boi Delivery Franchising LTDA', cnpj: '67.590.817/0001-38',
  endereco: 'Rua Independência, 3582, Sala 04, Vila Santo Antonio, São José do Rio Preto/SP, CEP 15014-400',
};
export const ENCARREGADO = { nome: 'Administração Franquia Boi Delivery', email: 'adm@boidelivery.com.br' };

// Aviso de privacidade (LGPD). Descreve o que o portal realmente guarda (ver docs/p9/lgpd.md).
// Texto-base elaborado tecnicamente e confirmado pelo jurídico da franqueadora (informado pelo responsável, dez/2026). Mudanças relevantes devem passar de novo pelo jurídico.
export default function Privacidade() {
  return (
    <AuthLayout title="Aviso de privacidade" subtitle="Como o Portal do Franqueado Boi Delivery trata os seus dados pessoais."
      footer={<Link to="/login" className="lg-link">Voltar ao login</Link>}>
      <div className="lg-doc">
        <p className="xs muted">Atualizado em 14/12/2026.</p>

        <h2>Quem é responsável</h2>
        <p>A controladora dos dados tratados neste portal é a franqueadora <strong>{CONTROLADORA.razao}</strong> (CNPJ {CONTROLADORA.cnpj}), com sede na {CONTROLADORA.endereco}. O encarregado pelo tratamento de dados pessoais (LGPD, art. 41) é <strong>{ENCARREGADO.nome}</strong>: <a href={`mailto:${ENCARREGADO.email}`}>{ENCARREGADO.email}</a>.</p>

        <h2>Quais dados tratamos</h2>
        <ul>
          <li><strong>Conta:</strong> nome, e-mail, telefone, franquia, papel e status do seu acesso; para a equipe da franqueadora, também o segundo fator de autenticação.</li>
          <li><strong>Uso do portal:</strong> leituras e downloads de documentos, avanço em cursos e avaliações, notificações e suas preferências, favoritos e último acesso.</li>
          <li><strong>O que você envia:</strong> chamados, sugestões e anexos, conversas com o assistente Boi IA, peças criadas no Marketing Studio e anotações do mapa de oportunidades.</li>
          <li><strong>Segurança:</strong> registros das ações administrativas (quem fez o quê e quando).</li>
        </ul>

        <h2>Para que usamos</h2>
        <p>Para dar acesso ao portal e proteger a sua conta; entregar comunicados, documentos, campanhas e treinamentos da rede; atender chamados e sugestões; acompanhar a implantação da franquia; controlar custos e o uso dos recursos; e manter a segurança e a rastreabilidade do sistema. As bases legais são a execução do contrato de franquia, o cumprimento de obrigações legais e o legítimo interesse da rede (segurança e melhoria do serviço).</p>

        <h2>Com quem compartilhamos</h2>
        <ul>
          <li><strong>Supabase:</strong> hospedagem do banco de dados, da autenticação e dos arquivos, em São Paulo (Brasil).</li>
          <li><strong>Netlify:</strong> entrega do site; não guarda dados pessoais da sua conta.</li>
          <li><strong>OpenAI e Google:</strong> apenas quando você usa recursos de inteligência artificial (Boi IA, Marketing Studio) ou o mapa: o texto, as imagens ou a área consultada são enviados para gerar a resposta. Esse processamento pode ocorrer fora do Brasil.</li>
        </ul>
        <p>Não vendemos dados pessoais. O portal não usa cookies de publicidade; usamos apenas o armazenamento do navegador necessário para manter você conectado.</p>

        <h2>Por quanto tempo guardamos</h2>
        <p>As conversas com o Boi IA são apagadas automaticamente após 180 dias. Os demais dados ficam guardados enquanto a sua franquia estiver ativa e, depois, pelo prazo necessário para cumprir obrigações legais e contratuais e para defesa em disputas. Você pode pedir a eliminação do que não precisarmos manter.</p>

        <h2>Seus direitos</h2>
        <p>Você pode pedir confirmação de que tratamos seus dados, acesso, correção, anonimização ou eliminação de dados desnecessários, portabilidade, informação sobre compartilhamento e a revisão de decisões. Escreva para <a href={`mailto:${ENCARREGADO.email}`}>{ENCARREGADO.email}</a>; respondemos em até 15 dias.</p>
      </div>
    </AuthLayout>
  );
}
