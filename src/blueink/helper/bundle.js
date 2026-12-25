const { fileFromPathSync } = require('formdata-node/file-from-path')
const { FormData, File } = require('formdata-node')
const { FormDataEncoder } = require('form-data-encoder')
const { Readable } = require('stream')
const get = require('lodash.get')
const has = require('lodash.has')
const isEmpty = require('lodash.isempty')

const { FIELD_KIND } = require('../constants.js')
const { generateKey } = require('../../util/utility.js')

class BundleHelper {
  /**
   * Define a Bundle Helper
   * @param {object} newBundleData
   * @param {string} newBundleData.label
   * @param {string} newBundleData.requester_email
   * @param {string} newBundleData.requester_name
   * @param {string} newBundleData.email_subject
   * @param {string} newBundleData.email_message
   * @param {boolean} newBundleData.in_order
   * @param {string[]} newBundleData.cc_emails
   * @param {number} newBundleData.reminder_offset
   * @param {number} newBundleData.reminder_interval
   * @param {number} newBundleData.reminder_expires
   * @param {boolean} newBundleData.cc_sender
   * @param {string} newBundleData.status
   */
  constructor (newBundleData) {
    // Initialize bundle
    this.bundleData = { ...newBundleData }

    if (!has(newBundleData, 'cc_emails')) {
      this.bundleData.cc_emails = []
    }
    if (!has(newBundleData, 'documents')) {
      this.bundleData.documents = []
    }
    if (!has(newBundleData, 'packets')) {
      this.bundleData.packets = []
    }

    // Store the file info and will return it as FormData when the asData method get called.
    this.files = {}
  }

  /**
   * Add a new Document to the bundle.
   * @param {object} newDoc - Must include either file_url, file_path, file_data, file_b64, or file_html.
   * @param {string} [newDoc.file_url] - The url to the pdf document. If file_url is provided, file_path and file_data will be ignored.
   * @param {string} [newDoc.file_path] -The path to the pdf file. If file_path is provided, file_data will be ignored.
   * @param {object} [newDoc.file_data] - The data of the file.
   * @param {string} [newDoc.file_b64] - The base 64 string of the file.
   * @param {string} [newDoc.file_html] - The HTML content to convert to PDF.
   * @returns - Key of the Document.
   */
  #addDocument = (newDoc) => {
    const key = generateKey('doc')
    if (!newDoc.key) newDoc.key = key
    if (!newDoc.fields) newDoc.fields = []

    if (
      !has(newDoc, 'file_path') &&
      !has(newDoc, 'file_url') &&
      !has(newDoc, 'file_data') &&
      !has(newDoc, 'file_b64') &&
      !has(newDoc, 'file_html')
    ) {
      /* eslint-disable no-throw-literal */
      throw [
        {
          field: 'file_path/file_url/file_data/file_b64/file_html',
          message: 'This field must not be blank.'
        }
      ]
      /* eslint-enable no-throw-literal */
    }

    // File path is used
    if (newDoc.file_path) {
      if (!has(newDoc, 'file_index')) {
        // Find current index
        const index = this.bundleData.documents.filter((doc) =>
          has(doc, 'file_index')
        ).length
        newDoc.file_index = index
      }

      const file = fileFromPathSync(newDoc.file_path)

      // Form Data will store all of the files
      this.files[`files[${newDoc.file_index}]`] = file
      delete newDoc.file_path
    } else if (newDoc.file_data) {
      // File data is used
      if (!has(newDoc, 'file_index')) {
        // Find current index
        const index = this.bundleData.documents.filter((doc) =>
          has(doc, 'file_index')
        ).length

        newDoc.file_index = index
      }
      const file = new File(
        [newDoc.file_data.buffer],
        newDoc.file_data.originalname
      )
      this.files[`files[${newDoc.file_index}]`] = file
      delete newDoc.file_data
    } else if (newDoc.file_b64) {
      // File Base64 is used
      if (!has(newDoc, 'file_index')) {
        // Find current index
        const index = this.bundleData.documents.filter((doc) =>
          has(doc, 'file_index')
        ).length

        newDoc.file_index = index
      }
      const file = new File(
        [Buffer.from(newDoc.file_b64, 'base64')],
        newDoc.file_name
      )
      this.files[`files[${newDoc.file_index}]`] = file
      delete newDoc.file_b64
    }

    this.bundleData.documents.push(newDoc)
    return newDoc.key
  }

  /**
   * Add document by file path.
   * @param {string} filePath - Path to the file.
   * @param {object} additionalFields - Addition fields
   * @returns - Key of the Document Template.
   */
  addDocumentByPath = (filePath, additionalFields = {}) => {
    return this.#addDocument({ file_path: filePath, ...additionalFields })
  }

  /**
   * Add document by file url.
   * @param {string} fileURL - File URL.
   * @param {object} additionalFields - Addition fields
   * @returns - Key of the Document Template.
   */
  addDocumentByUrl = (fileURL, additionalFields = {}) => {
    return this.#addDocument({ file_url: fileURL, ...additionalFields })
  }

  /**
   * Add document by file data.
   * @param {object} fileData - File data
   * @param {object} additionalFields - Addition fields
   * @returns - Key of the Document Template.
   */
  addDocumentByFile = (fileData, additionalFields = {}) => {
    return this.#addDocument({ file_data: fileData, ...additionalFields })
  }

  /**
   * Add document by base64 string.
   * @param {string} fileName - String of the file name
   * @param {string} fileB64 - Base 64 string of the file
   * @param {object} additionalFields - Addition fields
   * @returns - Key of the Document Template.
   */
  addDocumentByB64 = (fileName, fileB64, additionalFields = {}) => {
    return this.#addDocument({
      file_name: fileName,
      file_b64: fileB64,
      ...additionalFields
    })
  }

  /**
   * Add document by HTML content.
   * The HTML content will be converted to PDF server-side.
   * @param {string} htmlContent - HTML content string.
   * @param {object} additionalFields - Additional fields (e.g. filename, html_fields_mode)
   * @returns - Key of the Document.
   */
  addDocumentByHtml = (htmlContent, additionalFields = {}) => {
    return this.#addDocument({ file_html: htmlContent, ...additionalFields })
  }

  /**
   * Add a Document Template to the bundle.
   * @param {object} template - Must include valid template id from BlueInk Dashboard.
   * @param {string} template.template_id
   * @returns - Key of the Document Template.
   */
  addDocumentTemplate = (template) => {
    const error = []
    const noBlankMessage = 'This field must not be blank.'
    if (!template.key) template.key = generateKey('tem')

    // Check template_id
    if (!template.template_id) {
      error.push({
        field: 'template_id',
        message: noBlankMessage
      })
    }

    // Check assignments
    if (has(template, 'assignments') && !Array.isArray(template.assignments)) {
      error.push({
        field: 'assignments',
        message: 'This field must be an array'
      })
    } else {
      for (const i in template.assignments) {
        if (!template.assignments[i].role) {
          error.push({
            field: `assignments[${i}].role`,
            message: noBlankMessage
          })
        }
        if (!template.assignments[i].signer) {
          error.push({
            field: `assignments[${i}].signer`,
            message: noBlankMessage
          })
        }
      }
    }

    // Check field_values
    if (template.field_values && !Array.isArray(template.field_values)) {
      error.push({
        field: 'field_values',
        message: 'This field must be an array.'
      })
    } else {
      for (const i in template.field_values) {
        if (!template.field_values[i].key) {
          error.push({
            field: `field_values[${i}].key`,
            message: noBlankMessage
          })
        }
      }
    }

    if (isEmpty(error)) {
      this.bundleData.documents.push(template)
      return template.key
    } else throw error
  }

  /**
   * Assign a Role to a Signer (Packet). Used when a Document Template is used.
   * @param {string} signerKey
   * @param {string} templateKey
   * @param {string} roleKey
   */
  assignRole = (signerKey, templateKey, roleKey) => {
    // Check if signer exists
    const signerIndex = this.bundleData.packets.findIndex(
      (signer) => signer.key === signerKey
    )
    if (signerIndex === -1) throw new Error('Signer key is invalid.')

    // Find the template
    const template = this.bundleData.documents.find(
      (template) => template.key === templateKey
    )
    if (!template) throw new Error('Document key is invalid.')
    if (!has(template, 'template_id')) {
      throw new Error(`Document with key ${templateKey} is not a template.`)
    }
    if (!template.assignments || !Array.isArray(template.assignments)) {
      template.assignments = [{ role: roleKey, signer: signerKey }]
    } else {
      template.assignments.push({ role: roleKey, signer: signerKey })
    }
    return template
  }

  /**
   * Add an Envelope Template to the bundle.
   * Envelope Templates are reusable document workflows with predefined documents,
   * field layouts, signer roles, and configuration settings.
   * @param {object} envelopeTemplate - Must include valid envelope template id.
   * @param {string} envelopeTemplate.template_id - The ID of the envelope template (format: T-xxx)
   * @param {Array<object>} [envelopeTemplate.field_values] - Field values to populate.
   *   Each item requires `key` and `initial_value`, and accepts optional `document_key`
   *   (`documents[].key`) to disambiguate a field key shared across multiple documents.
   * @returns - The envelope template configuration
   */
  addEnvelopeTemplate = (envelopeTemplate) => {
    const error = []
    const noBlankMessage = 'This field must not be blank.'

    // Check template_id
    if (!envelopeTemplate.template_id) {
      error.push({
        field: 'template_id',
        message: noBlankMessage
      })
    }

    // Check field_values if provided
    if (envelopeTemplate.field_values && !Array.isArray(envelopeTemplate.field_values)) {
      error.push({
        field: 'field_values',
        message: 'This field must be an array.'
      })
    } else if (envelopeTemplate.field_values) {
      for (const i in envelopeTemplate.field_values) {
        if (!envelopeTemplate.field_values[i].key) {
          error.push({
            field: `field_values[${i}].key`,
            message: noBlankMessage
          })
        }
      }
    }

    if (isEmpty(error)) {
      // Store envelope_template configuration in bundleData
      this.bundleData.envelope_template = envelopeTemplate /* eslint-disable-line camelcase */
      return envelopeTemplate
    } else throw error
  }

  /**
   * Add an Auto Placement field to the Document.
   * Auto Placement automatically places fields on PDFs based on specific string inputs.
   * @param {string} docKey - The Key of the Document.
   * @param {object} autoPlacement - Auto Placement configuration
   * @param {string} autoPlacement.kind - Field type (sig, sdt, txt, chk, etc.)
   * @param {string} autoPlacement.search - String to search for in the document
   * @param {number} [autoPlacement.h] - Height of the field
   * @param {number} [autoPlacement.w] - Width of the field
   * @param {number} [autoPlacement.offset_x] - X offset from the search string
   * @param {number} [autoPlacement.offset_y] - Y offset from the search string
   * @param {string[]} [autoPlacement.editors] - Array of signer keys who can edit this field
   * @returns {string} - Key of the Auto Placement field.
   */
  addAutoPlacement = (docKey, autoPlacement) => {
    const errors = []
    const noBlankMessage = 'This field must not be blank.'

    // Validate required fields
    if (!autoPlacement.kind) {
      errors.push({
        field: 'kind',
        message: noBlankMessage
      })
    }
    if (!autoPlacement.search) {
      errors.push({
        field: 'search',
        message: noBlankMessage
      })
    }

    // Validate kind is valid
    if (autoPlacement.kind && !Object.values(FIELD_KIND).includes(autoPlacement.kind)) {
      errors.push({
        field: 'kind',
        message: 'kind is invalid.'
      })
    }

    // Validate editors if provided
    if (has(autoPlacement, 'editors') && !Array.isArray(autoPlacement.editors)) {
      errors.push({
        field: 'editors',
        message: 'This field must be an array'
      })
    }

    // Find the document
    const document = this.bundleData.documents.find(
      (doc) => doc.key === docKey
    )
    if (!document) {
      errors.push({
        field: 'docKey',
        message: `Document with key ${docKey} is invalid.`
      })
    }

    if (!isEmpty(errors)) throw errors

    // Initialize auto_placements array if it doesn't exist
    if (!document.auto_placements) {
      document.auto_placements = [] /* eslint-disable-line camelcase */
    }

    document.auto_placements.push(autoPlacement) /* eslint-disable-line camelcase */
    return autoPlacement.search
  }

  /**
   * Add a Signer (Packet) to the bundle
   * @param {object} newSigner
   * @param {string} [newSigner.key]
   * @param {string} newSigner.name
   * @param {string} newSigner.email
   * @param {string} [newSigner.phone]
   * @param {boolean} [newSigner.auth_sms]
   * @param {boolean} [newSigner.auth_selfie]
   * @param {boolean} [newSigner.auth_id]
   * @param {string} [newSigner.deliver_via]
   * @returns - Key of the Signer.
   */
  addSigner = (newSigner) => {
    const key = generateKey('signer')
    if (!newSigner.key) {
      newSigner.key = key
    }
    this.bundleData.packets.push(newSigner)
    return newSigner.key
  }

  /**
   * Add a new Field to the Document. Field only need for DocumentRequest.
   * @param {string} docKey - The Key of the Document.
   * @param {object} newField - New Field
   * @param {string} newField.kind
   * @param {string} newField.x
   * @param {string} newField.y
   * @param {string} newField.w
   * @param {string} newField.h
   * @returns {string} - Key of the Field.
   */
  addField = (docKey, newField) => {
    const errors = []
    const noBlankMessage = 'This field must not be blank.'

    const requiredFields = ['kind', 'x', 'y', 'w', 'h']
    requiredFields.forEach((field) => {
      if (!newField[field]) {
        errors.push({
          field,
          message: noBlankMessage
        })
      }
    })

    if (!Object.values(FIELD_KIND).includes(newField.kind)) {
      errors.push({
        field: 'kind',
        message: 'kind is invalid.'
      })
    }
    if (!newField.key) newField.key = generateKey('field')

    const document = this.bundleData.documents.find(
      (doc) => doc.key === docKey
    )
    if (!document) {
      errors.push({
        field: 'docKey',
        message: `Document with key ${docKey} is invalid.`
      })
    }
    if (has(newField, 'editors') && !Array.isArray(newField.editors)) {
      errors.push({
        field: 'editors',
        message: 'This field must be an array'
      })
    }

    if (!isEmpty(errors)) throw errors

    document.fields.push(newField)
    return newField.key
  }

  /**
   * Initialize field value
   * @param {string} docKey - The Key of the Document.
   * @param {string} fieldKey - The Key of the Field.
   * @param {(string|boolean)} value - The value of the Field.
   * @returns - Key of the Field.
   */
  initializeField = (docKey, fieldKey, value) => {
    const document = this.bundleData.documents.find(
      (doc) => doc.key === docKey
    )
    if (!document) {
      throw new Error(`Document with key ${docKey} is invalid.`)
    }

    const isTemplate = has(document, 'template_id') // Document is template
    if (isTemplate) {
      const fieldValues = get(document, 'field_values', [])
      const index = fieldValues.findIndex((field) => field.key === fieldKey)
      if (index !== -1) {
        fieldValues[index].initial_value = value
      } else {
        fieldValues.push({
          key: fieldKey,
          initial_value: value
        })
      }
      document.field_values = [...fieldValues]
      return fieldKey
    } else {
      const fields = get(document, 'fields', [])
      const index = fields.findIndex((field) => field.key === fieldKey)
      if (index !== -1) {
        fields[index].initial_value = value
        document.fields = [...fields]
      } else {
        throw new Error(
          `Field with key ${fieldKey} cannot be found. The field must be added first.`
        )
      }
      return fieldKey
    }
  }

  /**
   * Set Document value
   * @param {string} docKey
   * @param {string} key
   * @param {any} value
   */
  setValue = (docKey, key, value) => {
    const document = this.bundleData.documents.find(
      (doc) => doc.key === docKey
    )
    if (!document) {
      throw new Error(`Document with key ${docKey} is invalid.`)
    }
    document[key] = value
    return document
  }

  /**
   * Return the data for bundle.create
   * @returns - Bundle Data
   */
  asData = () => {
    // File is attached
    if (!isEmpty(this.files)) {
      const form = new FormData()
      for (const key in this.files) {
        form.append(key, this.files[key])
      }
      form.append('bundle_request', JSON.stringify(this.bundleData))
      const encoder = new FormDataEncoder(form)
      return { data: Readable.from(encoder), headers: encoder.headers }
    }
    return this.bundleData
  }
}

module.exports = BundleHelper
