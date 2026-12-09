import timbreOficial from '../../assets/capo-timbre-oficial.png'
import { buildNutritionDocumentPdf, type NutritionPdfMunicipalLogo } from './nutrition-document-pdf'

// A Prefeitura está no terço direito do timbre já homologado (1448 × 231).
// Extração somente em memória, sem gravar imagem do CAPO ou alterar assets oficiais.
async function municipalLogo(): Promise<NutritionPdfMunicipalLogo> {
  const image = new Image()
  image.decoding = 'async'
  image.src = timbreOficial
  await new Promise<void>((resolve, reject) => {
    if (image.complete && image.naturalWidth > 0) { resolve(); return }
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('Logotipo da Prefeitura indisponível.'))
  })
  if (image.naturalWidth !== 1448 || image.naturalHeight !== 231) {
    throw new Error('O timbre oficial foi alterado. Não é seguro gerar o PDF da Estomaterapia.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = 438
  canvas.height = 194
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponível para gerar o PDF.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  // Apenas brasão e identidade da Prefeitura; exclui logo CAPO, textos e régua inferior.
  ctx.drawImage(image, 1010, 0, 438, 194, 0, 0, 438, 194)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.94)
  const base64 = dataUrl.split(',')[1]
  if (!base64) throw new Error('Não foi possível incorporar a logo municipal.')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return { bytes, width: canvas.width, height: canvas.height }
}

export async function buildEstomaterapiaNutritionPdf(
  data: Readonly<Record<string, unknown>>,
): Promise<Blob> {
  if (!data.patient_id || !data.cms || !data.appointment_id || !data.professional_id) {
    throw new Error('Atendimento de Estomaterapia não validado.')
  }
  if (data.professional_id !== 'a15e4860-82be-44cf-965c-2d76fb66c062') {
    throw new Error('Profissional não autorizado para este documento.')
  }
  // Identificação única provém de RPC autenticada ligada ao atendimento externo.
  // Nunca recebe ou gera o número CAPO.
  const pdfData: Record<string, unknown> = {
    professional_id: data.professional_id,
    patient_name: data.patient_name,
    cms: data.cms,
    author_name: data.author_name,
    author_registration: data.author_registration,
    created_at: new Date().toISOString(),
    patient_number: '',
    plan_snapshot: data.plan_snapshot,
  }
  return buildNutritionDocumentPdf(pdfData, await municipalLogo())
}
