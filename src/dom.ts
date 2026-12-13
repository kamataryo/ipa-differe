export const $ = <T extends Element>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]) => {
  const node = document.createElement(tag)
  node.className = className
  node.append(...children)
  return node
}

export const button = (className: string, label: string, onclick: () => void, ...children: (Node | string)[]) => {
  const node = el('button', className, ...children)
  node.type = 'button'
  if (!children.length) node.ariaLabel = label
  node.onclick = onclick
  return node
}
