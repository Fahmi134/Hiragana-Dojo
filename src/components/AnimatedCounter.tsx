import React, { useRef } from 'react'
import { useCountUp } from '../motion'

interface AnimatedCounterProps {
  value: number
  className?: string
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({ value, className }) => {
  const spanRef = useRef<HTMLSpanElement | null>(null)
  useCountUp(spanRef, value)

  return (
    <span ref={spanRef} className={className}>
      {value}
    </span>
  )
}
