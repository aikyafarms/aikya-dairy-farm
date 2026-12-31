import {useState} from 'react'
import {billMessage,whatsappLink,whatsappNumber} from '../domain/billMessage'
import './WhatsApp.css'

export default function BillShare({customer,bill,month}) {
  const [type,setType]=useState('bill'),[consent,setConsent]=useState(false),[notice,setNotice]=useState('')
  const reminder=type==='reminder'
  const message=billMessage(customer,bill,month,reminder&&bill.balance>0)
  const url=whatsappLink(customer.phone,message)
  // Key the review to the exact message and recipient. Changes invalidate consent.
  const fingerprint=JSON.stringify([customer.id,customer.phone,message])
  const approved=consent===fingerprint
  return <section className="bill-share" aria-label="Share milk bill">
    <h3>Share on WhatsApp</h3>
    <div className="bill-share-options"><label>Message type<select value={type} onChange={e=>{setType(e.target.value);setConsent(false);setNotice('')}}><option value="bill">Monthly bill</option>{bill.balance>0&&<option value="reminder">Payment reminder</option>}</select></label></div>
    <p>Recipient: <strong>{customer.name}</strong> · {whatsappNumber(customer.phone)?'+'+whatsappNumber(customer.phone):'Invalid mobile number'}</p>
    <textarea aria-label="Bill message preview" readOnly rows={10} value={message}/>
    <label className="bill-consent"><input type="checkbox" checked={approved} onChange={e=>setConsent(e.target.checked?fingerprint:false)}/> I have verified this recipient and have permission to message them.</label>
    <div className="wa-actions">
      <button className="cancel-btn" onClick={async()=>{try{await navigator.clipboard.writeText(message);setNotice('Bill copied.')}catch{setNotice('Select and copy the message manually.')}}}>Copy bill</button>
      {approved&&url?<a className="wa-send" href={url} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>:<button disabled className="primary-btn">Open WhatsApp</button>}
    </div>
    {notice&&<p role="status">{notice}</p>}
    <small>Free manual sharing. Review and press Send in WhatsApp; the app does not send automatically.</small>
  </section>
}
