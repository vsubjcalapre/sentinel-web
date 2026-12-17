import { beforeEach, describe, expect, it } from 'vitest'
import { COMPLIANCE_META } from '~/data/compliance'
import type { ApiUserProfile } from '~/types/api'
import { createApiClient } from '~/utils/apiClient'
import { DISPLAY_NAME_MAX_LENGTH, toUserProfile } from '~/utils/contributorConsent'
import { mockApiTransport, resetMockApiState } from '~/utils/mockApi'
import { buildProfilePatch, validateDisplayName } from '~/utils/profileSettings'

describe('Profile wire contract & validation (Seam 1)', () => {
  beforeEach(() => {
    resetMockApiState()
  })

  it('returns the sentinel-api GET /v1/me wire shape and maps it via toUserProfile', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-contributor',
    })

    const res = await client.get<ApiUserProfile>('/v1/me')
    expect(res.feedback.opCode).toBe('PROFILE_OK')
    expect(res.data).toMatchObject({
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentPolicyVersion: COMPLIANCE_META.policyVersion,
      consentCurrent: true,
    })
    expect(res.data.consentRecordedAt).toBeTruthy()

    const mapped = toUserProfile(res.data)
    expect(mapped).toEqual({
      displayName: 'Elena Santos',
      role: 'contributor',
      attributionPreference: 'display_name',
      consentRequired: false,
      consentNoticeVersion: COMPLIANCE_META.policyVersion,
      consentGivenAt: res.data.consentRecordedAt,
      licenseAcceptedAt: res.data.consentRecordedAt,
    })
  })

  it('updates displayName and attributionPreference via PATCH /v1/me without requiring current consent', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-newcomer',
    })

    const res = await client.patch<ApiUserProfile>('/v1/me', {
      displayName: '  Juan Dela Cruz  ',
      attributionPreference: 'anonymous',
    })

    expect(res.feedback.opCode).toBe('PROFILE_UPDATED')
    expect(res.data.displayName).toBe('Juan Dela Cruz')
    expect(res.data.attributionPreference).toBe('anonymous')
    expect(res.data.consentCurrent).toBe(false)
  })

  it('rejects empty body, unknown fields, and invalid display names on PATCH /v1/me with 400 VALIDATION_ERROR', async () => {
    const client = createApiClient({
      mode: 'mock',
      mockTransport: mockApiTransport,
      getAccessToken: () => 'mock-contributor',
    })

    await expect(client.patch('/v1/me', {})).rejects.toMatchObject({
      status: 400,
      opCode: 'VALIDATION_ERROR',
    })

    await expect(
      client.patch('/v1/me', { publicAttributionEnabled: false }),
    ).rejects.toMatchObject({
      status: 400,
      opCode: 'VALIDATION_ERROR',
    })

    await expect(client.patch('/v1/me', { displayName: '   ' })).rejects.toMatchObject({
      status: 400,
      opCode: 'VALIDATION_ERROR',
    })

    await expect(
      client.patch('/v1/me', { displayName: 'A'.repeat(41) }),
    ).rejects.toMatchObject({
      status: 400,
      opCode: 'VALIDATION_ERROR',
    })

    await expect(
      client.patch('/v1/me', { displayName: 'Elena\nSantos' }),
    ).rejects.toMatchObject({
      status: 400,
      opCode: 'VALIDATION_ERROR',
    })
  })

  it('validates display names against the 40-char and control-char rules', () => {
    expect(DISPLAY_NAME_MAX_LENGTH).toBe(40)
    expect(validateDisplayName('   ')).toBeTruthy()
    expect(validateDisplayName('A'.repeat(40))).toBeNull()
    expect(validateDisplayName('A'.repeat(41))).toBeTruthy()
    expect(validateDisplayName('Elena\tSantos')).toBeTruthy()
    expect(validateDisplayName('Elena\u2028Santos')).toBeTruthy()
    expect(validateDisplayName('Elena\u2029Santos')).toBeTruthy()
    expect(validateDisplayName('  Dr. Ana Reyes  ')).toBeNull()
  })

  it('builds a minimal PATCH payload containing only changed fields', () => {
    const current = {
      displayName: 'Elena Santos',
      attributionPreference: 'display_name' as const,
    }

    expect(
      buildProfilePatch(current, {
        displayName: '  Elena Santos  ',
        attributionPreference: 'display_name',
      }),
    ).toBeNull()

    expect(
      buildProfilePatch(current, {
        displayName: 'Elena S.',
        attributionPreference: 'display_name',
      }),
    ).toEqual({ displayName: 'Elena S.' })

    expect(
      buildProfilePatch(current, {
        displayName: 'Elena Santos',
        attributionPreference: 'anonymous',
      }),
    ).toEqual({ attributionPreference: 'anonymous' })

    expect(
      buildProfilePatch(current, {
        displayName: '  Elena S. ',
        attributionPreference: 'anonymous',
      }),
    ).toEqual({ displayName: 'Elena S.', attributionPreference: 'anonymous' })
  })
})
