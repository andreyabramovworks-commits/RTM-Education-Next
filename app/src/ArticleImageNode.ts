import { Node } from '@tiptap/core'

export const articleImageNode = Node.create({
  name: 'articleImage',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      assetId: { default: null, parseHTML: element => element.getAttribute('data-asset-id'), renderHTML: attributes => ({ 'data-asset-id': attributes.assetId }) },
      alt: { default: '', parseHTML: element => element.getAttribute('alt') || '', renderHTML: attributes => ({ alt: attributes.alt }) },
    }
  },
  parseHTML() { return [{ tag: 'img[data-type="article-image"]' }] },
  renderHTML({ HTMLAttributes }) {
    const assetId = HTMLAttributes['data-asset-id']
    return ['img', { ...HTMLAttributes, 'data-type': 'article-image', role: 'button', tabIndex: 0,
      'aria-label': 'Открыть изображение во весь экран',
      src: typeof assetId === 'string' && /^[0-9a-f-]{36}$/i.test(assetId) ? `/education-next/api/media/${assetId}` : '' }]
  },
})
