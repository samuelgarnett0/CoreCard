import { type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'
import { useBackHandler } from '../lib/back'

interface Props {
  open: boolean
  onClose: () => void
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
  maxWidth?: number
}

/** Bottom sheet on phones (drag down to dismiss), centred glass dialog on tablets/unfolded foldables. */
export function Sheet({ open, onClose, title, actions, children, maxWidth = 640 }: Props) {
  useBackHandler(open, onClose)
  const controls = useDragControls()
  // Portal to <body>: an animated ancestor (transform/filter) would otherwise become the
  // containing block for position:fixed and push the sheet off-screen.
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="overlay"
            className="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <div className="sheet-wrap" key="wrap">
            <motion.div
              className="sheet glass"
              role="dialog"
              aria-modal="true"
              style={{ ['--sheet-max' as string]: `${maxWidth}px` }}
              initial={{ y: '100%', opacity: 0.6, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: '100%', opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
              drag="y"
              dragListener={false}
              dragControls={controls}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.05, bottom: 0.9 }}
              onDragEnd={(_, info) => {
                if (info.offset.y > 120 || info.velocity.y > 700) onClose()
              }}
            >
              <div className="sheet-handle" onPointerDown={(e) => controls.start(e)} />
              <div className="sheet-head" onPointerDown={(e) => controls.start(e)}>
                <h3 className="ellipsis">{title}</h3>
                {actions}
                <button className="btn icon sm ghost" onClick={onClose} aria-label="Close" onPointerDown={(e) => e.stopPropagation()}>
                  <X size={20} />
                </button>
              </div>
              <div className="sheet-body">{children}</div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}
