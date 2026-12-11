import { Node } from '@tiptap/core'
import { createElement } from 'react'
import { ReactNodeViewRenderer } from '@tiptap/react'
import MediaBlock from './MediaEmbed'

export const mediaEmbedNode = (assignmentId?: string) => Node.create({
  name: 'mediaEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      assetId: { default: null, parseHTML: element => element.getAttribute('data-asset-id'), renderHTML: attributes => ({ 'data-asset-id': attributes.assetId }) },
      caption: { default: '', parseHTML: element => element.getAttribute('data-caption') || '', renderHTML: attributes => ({ 'data-caption': attributes.caption }) },
      completionMode: { default: 'button', parseHTML: element => element.getAttribute('data-completion-mode') || 'button', renderHTML: attributes => ({ 'data-completion-mode': attributes.completionMode }) },
      watchThresholdPercent: { default: 90, parseHTML: element => Number(element.getAttribute('data-watch-threshold') || 90), renderHTML: attributes => ({ 'data-watch-threshold': attributes.watchThresholdPercent }) },
      playlistName: { default: '', parseHTML: element => element.getAttribute('data-playlist-name') || '', renderHTML: attributes => ({ 'data-playlist-name': attributes.playlistName }) },
    }
  },
  parseHTML() { return [{ tag: 'div[data-type="media-embed"]' }] },
  renderHTML({ HTMLAttributes }) { return ['div', { ...HTMLAttributes, 'data-type': 'media-embed' }] },
  addNodeView() { return ReactNodeViewRenderer(props => createElement(MediaBlock, {
    ...props, assignmentId, key: `${assignmentId || 'editor'}:${props.node.attrs.assetId}`,
  })) },
})
