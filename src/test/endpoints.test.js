const { BundleSubClient } = require('../blueink/subclients/bundle')
const { TemplateSubClient } = require('../blueink/subclients/template')
const { VerifySubClient } = require('../blueink/subclients/verify')

// Network-free unit tests that assert each subclient hits the correct
// HTTP method + path for the APIv2 2.16 endpoints. The request layer is
// replaced with a spy so no real HTTP calls are made (CI-safe).
const mockRequest = () => {
  const calls = []
  const record = (method) => (path, data) => {
    calls.push({ method, path, data })
    return Promise.resolve({ status: 200, data: {} })
  }
  return {
    calls,
    get: record('get'),
    post: record('post'),
    put: record('put'),
    patch: record('patch'),
    delete: record('delete')
  }
}

describe('2.16 endpoint construction', () => {
  describe('BundleSubClient', () => {
    it('update() PATCHes /bundles/{id}/', () => {
      const req = mockRequest()
      BundleSubClient(req).update('B-abc123', { signing_brand: 'X' })
      expect(req.calls[0].method).toBe('patch')
      expect(req.calls[0].path).toBe('/bundles/B-abc123/')
      expect(req.calls[0].data).toEqual({ signing_brand: 'X' })
    })

    it('send() POSTs /bundles/{id}/send/', () => {
      const req = mockRequest()
      BundleSubClient(req).send('B-abc123')
      expect(req.calls[0].method).toBe('post')
      expect(req.calls[0].path).toBe('/bundles/B-abc123/send/')
    })

    it('validate() PUTs /bundles/{id}/validate/', () => {
      const req = mockRequest()
      BundleSubClient(req).validate('B-abc123')
      expect(req.calls[0].method).toBe('put')
      expect(req.calls[0].path).toBe('/bundles/B-abc123/validate/')
    })

    it('createPreparationSession() POSTs /bundles/preparation_session/', () => {
      const req = mockRequest()
      const data = {
        allow_add_signers: false,
        send_button: { text: 'Submit', color: '#ffffff', background_color: '#111827' }
      }
      BundleSubClient(req).createPreparationSession(data)
      expect(req.calls[0].method).toBe('post')
      expect(req.calls[0].path).toBe('/bundles/preparation_session/')
      expect(req.calls[0].data).toEqual(data)
    })
  })

  describe('TemplateSubClient', () => {
    it('update() PATCHes /templates/{id}/', () => {
      const req = mockRequest()
      TemplateSubClient(req).update('T-abc123', { metadata: { a: 1 } })
      expect(req.calls[0].method).toBe('patch')
      expect(req.calls[0].path).toBe('/templates/T-abc123/')
      expect(req.calls[0].data).toEqual({ metadata: { a: 1 } })
    })

    it('delete() DELETEs /templates/{id}/', () => {
      const req = mockRequest()
      TemplateSubClient(req).delete('T-abc123')
      expect(req.calls[0].method).toBe('delete')
      expect(req.calls[0].path).toBe('/templates/T-abc123/')
    })

    it('validate() GETs /templates/{id}/validate/', () => {
      const req = mockRequest()
      TemplateSubClient(req).validate('T-abc123')
      expect(req.calls[0].method).toBe('get')
      expect(req.calls[0].path).toBe('/templates/T-abc123/validate/')
    })

    it('createPreparationSession() POSTs /templates/preparation_session/', () => {
      const req = mockRequest()
      const data = { allowed_data_flow_tags: ['customer_name', 'acme:*'] }
      TemplateSubClient(req).createPreparationSession(data)
      expect(req.calls[0].method).toBe('post')
      expect(req.calls[0].path).toBe('/templates/preparation_session/')
      expect(req.calls[0].data).toEqual(data)
    })
  })

  describe('VerifySubClient', () => {
    it('create() POSTs /verify/', () => {
      const req = mockRequest()
      VerifySubClient(req).create({ hash: 'deadbeef' })
      expect(req.calls[0].method).toBe('post')
      expect(req.calls[0].path).toBe('/verify/')
      expect(req.calls[0].data).toEqual({ hash: 'deadbeef' })
    })
  })

  describe('Client registration', () => {
    it('registers the verify subclient', () => {
      const Client = require('../blueink/client')
      const client = new Client('fake-key')
      expect(client.verify).toBeDefined()
      expect(typeof client.verify.create).toBe('function')
      expect(typeof client.bundles.update).toBe('function')
      expect(typeof client.bundles.send).toBe('function')
      expect(typeof client.bundles.validate).toBe('function')
      expect(typeof client.templates.update).toBe('function')
      expect(typeof client.templates.delete).toBe('function')
      expect(typeof client.templates.validate).toBe('function')
      expect(typeof client.templates.createPreparationSession).toBe('function')
      expect(typeof client.bundles.createPreparationSession).toBe('function')
    })
  })

  describe('Event types', () => {
    it('includes 2.16 event types', () => {
      const { EVENT_TYPE } = require('../blueink/constants')
      const values = Object.values(EVENT_TYPE)
      expect(values).toContain('packet_declined')
      expect(values).toContain('bundle_signer_reassigned')
    })

    it('includes 2.20 document template event types', () => {
      const { EVENT_TYPE } = require('../blueink/constants')
      expect(EVENT_TYPE.EVENT_DOC_TEMPLATE_CREATED).toBe('doc_template_created')
      expect(EVENT_TYPE.EVENT_DOC_TEMPLATE_UPDATED).toBe('doc_template_updated')
      expect(EVENT_TYPE.EVENT_DOC_TEMPLATE_DELETED).toBe('doc_template_deleted')
    })

    it('includes 2.22 packet_sent and bundle_expired event types', () => {
      const { EVENT_TYPE } = require('../blueink/constants')
      expect(EVENT_TYPE.EVENT_PACKET_SENT).toBe('packet_sent')
      expect(EVENT_TYPE.EVENT_BUNDLE_EXPIRED).toBe('bundle_expired')
    })
  })

  describe('APIv2 2.18 constants', () => {
    it('includes stamp field kind and reassigned packet status', () => {
      const { FIELD_KIND, PACKET_STATUS } = require('../blueink/constants')
      expect(FIELD_KIND.STAMP).toBe('stp')
      expect(Object.values(FIELD_KIND)).toContain('stp')
      expect(PACKET_STATUS.REASSIGNED).toBe('ra')
      expect(Object.values(PACKET_STATUS)).toContain('ra')
    })
  })

  describe('APIv2 2.19 endpoints', () => {
    it('exposes generateFiles on the same path as listFiles', () => {
      const { BUNDLES } = require('../blueink/endpoints')
      expect(BUNDLES.LIST_FILES('abc123')).toBe('/bundles/abc123/files/')
    })
  })

  describe('APIv2 2.20 endpoints', () => {
    it('exposes template delete and preparation session paths', () => {
      const { TEMPLATES } = require('../blueink/endpoints')
      expect(TEMPLATES.DELETE('T-abc123')).toBe('/templates/T-abc123/')
      expect(TEMPLATES.CREATE_PREPARATION_SESSION).toBe(
        '/templates/preparation_session/'
      )
    })
  })

  describe('APIv2 2.21 / 2.22 endpoints', () => {
    it('exposes bundle preparation session path', () => {
      const { BUNDLES } = require('../blueink/endpoints')
      expect(BUNDLES.CREATE_PREPARATION_SESSION).toBe(
        '/bundles/preparation_session/'
      )
    })
  })
})
