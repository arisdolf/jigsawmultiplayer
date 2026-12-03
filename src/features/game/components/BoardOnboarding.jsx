import Modal from '../../../shared/components/Modal'
import { Hand, Map as MapIcon, Puzzle, RotateCw } from 'lucide-react'
import '../styles/components/BoardOnboarding.css'

const STEPS = [
  {
    Icon: Hand,
    title: 'Pick up a piece',
    body: 'Tap any piece to pick it up. It will follow your cursor or finger.',
  },
  {
    Icon: Puzzle,
    title: 'Drop it in place',
    body: "Tap again anywhere on the board to drop the piece. It snaps when it's close enough.",
  },
  {
    Icon: MapIcon,
    title: 'Pan and zoom',
    body: 'Scroll or pinch to zoom in and out. Drag the board background to pan around.',
  },
]

const ROTATION_STEP = {
  Icon: RotateCw,
  title: 'Rotate pieces',
  body: 'Double-tap a piece to rotate it. Keep rotating until it looks right.',
}

export default function BoardOnboarding({ level, onClose }) {
  const steps = level?.allowRotation ? [...STEPS, ROTATION_STEP] : STEPS

  return (
    <Modal
      open
      onClose={onClose}
      title="How to play"
      description="A quick guide to get you started."
      className="board-onboarding-modal"
    >
      <ol className="onboarding-steps">
        {steps.map((step) => (
          <li key={step.title} className="onboarding-step">
            <span className="onboarding-step-icon" aria-hidden="true"><step.Icon size={23} strokeWidth={1.8} /></span>
            <div>
              <strong>{step.title}</strong>
              <p>{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="onboarding-actions">
        <button type="button" className="button button-primary" onClick={onClose}>
          Got it, let's go!
        </button>
      </div>
    </Modal>
  )
}
