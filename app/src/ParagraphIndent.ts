import { Extension } from '@tiptap/core'

export const ParagraphIndent = Extension.create({
  name: 'paragraphIndent',
  addGlobalAttributes() {
    return [{ types: ['paragraph', 'heading'], attributes: {
      indentLevel: {
        default: 0,
        parseHTML: element => {
          const level = Number(element.getAttribute('data-indent-level'))
          return Number.isInteger(level) && level >= 0 && level <= 8 ? level : 0
        },
        renderHTML: attributes => {
          const level = Number(attributes.indentLevel)
          if (!Number.isInteger(level) || level <= 0 || level > 8) return {}
          return { 'data-indent-level': level, style: `margin-left: ${level * 24}px` }
        },
      },
    } }]
  },
})
