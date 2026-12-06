import '@testing-library/jest-dom/vitest'
import 'vitest-canvas-mock'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => cleanup())
