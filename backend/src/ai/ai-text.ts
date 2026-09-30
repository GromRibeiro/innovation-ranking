/**
 * Utilitários puros de texto do módulo de IA: mascaramento de dados pessoais,
 * sanitização do texto enviado ao LLM e normalização das respostas.
 */

/** Limite do banco (ideas_summary_chk). */
export const MAX_SUMMARY_LENGTH = 280;
/** Limite pedido ao modelo e usado pelo heurístico (folga até o do banco). */
export const TARGET_SUMMARY_LENGTH = 200;
export const MAX_HEADLINE_LENGTH = 160;
export const MAX_HIGHLIGHT_LENGTH = 240;
export const MAX_HIGHLIGHTS = 5;

/** Limites do texto enviado ao LLM (os mesmos do CreateIdeaDto). */
export const MAX_PROMPT_TITLE_LENGTH = 200;
export const MAX_PROMPT_DESCRIPTION_LENGTH = 5000;

export const MASK_EMAIL = '[email]';
export const MASK_CPF = '[cpf]';
export const MASK_CNPJ = '[cnpj]';
export const MASK_PHONE = '[telefone]';

/**
 * Unicode (flag `u`): letras acentuadas na parte local e no domínio
 * (joão.silva@empresa.com.br, ana@café.com.br) são mascaradas por inteiro.
 * A pontuação logo após o e-mail (ponto final, vírgula, parênteses) fica fora
 * do match: o TLD precisa terminar em letra.
 */
const EMAIL_PATTERN =
  /[\p{L}\p{M}\p{N}._%+-]+@[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)*\.\p{L}{2,}/giu;
const CNPJ_PATTERN = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
/** 123.456.789-09, 12345678909 e também com espaços (123 456 789 09). */
const CPF_PATTERN = /\b\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}\b/g;
/** Com DDD: (11) 91234-5678, 11 91234-5678, +55 11 912345678, 1133334444. */
const PHONE_WITH_AREA_PATTERN =
  /(?:\+?55[\s.-]?)?(?:\(\d{2}\)|\b\d{2})[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g;
/** Sem DDD, somente com hífen (evita mascarar números comuns): 91234-5678. */
const PHONE_LOCAL_PATTERN = /\b9?\d{4}-\d{4}\b/g;

/**
 * Mascara e-mail, CNPJ, CPF e telefone no texto livre. A ordem importa: e-mails
 * contêm dígitos e CNPJ/CPF seriam confundidos com telefones.
 *
 * Risco residual: nomes próprios e outros identificadores em texto livre NÃO
 * são detectáveis por padrão e podem chegar ao LLM.
 */
export function maskPersonalData(text: string): string {
  // NFC primeiro: em NFD ("a" + U+0303) o acento é uma marca combinante; sem
  // normalizar, o e-mail seria cortado nela e o prefixo vazaria. \p{M} nas
  // classes cobre marcas que não têm forma composta.
  return text
    .normalize('NFC')
    .replace(EMAIL_PATTERN, MASK_EMAIL)
    .replace(CNPJ_PATTERN, MASK_CNPJ)
    .replace(CPF_PATTERN, MASK_CPF)
    .replace(PHONE_WITH_AREA_PATTERN, MASK_PHONE)
    .replace(PHONE_LOCAL_PATTERN, MASK_PHONE);
}

/**
 * Prepara texto de usuário para o prompt: mascara dados pessoais, remove
 * caracteres de controle, neutraliza `<`/`>` (o texto não consegue fechar as
 * tags delimitadoras do prompt) e limita o tamanho.
 */
export function sanitizeForPrompt(text: string, maxLength: number): string {
  const cleaned = maskPersonalData(text)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/</g, '‹')
    .replace(/>/g, '›')
    .trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Uma linha (quebras e espaços repetidos viram um espaço), sem espaços nas
 * pontas, truncada em `maxLength` com reticências na última palavra inteira.
 */
export function toSingleLine(text: string, maxLength: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= maxLength) return line;
  const cut = line.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > maxLength / 2 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s.,;:!?-]+$/, '')}…`;
}

/** Minúsculas e sem acentos (comparação de palavras-chave). */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Primeira letra minúscula, exceto siglas (ex.: "RPA", "TI"). */
export function lowerFirst(text: string): string {
  const firstWord = text.split(/\s/, 1)[0] ?? '';
  if (firstWord.length > 1 && firstWord === firstWord.toUpperCase()) {
    return text;
  }
  return text.charAt(0).toLowerCase() + text.slice(1);
}
