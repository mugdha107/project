import React, { useState } from 'react';
import { groupsAPI } from '../../utils/api';
import { toast } from 'react-toastify';
import './Modal.css';

const CreateGroupModal = ({ onClose, onGroupCreated }) => {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    members: []
  });
  const [memberInput, setMemberInput] = useState({ name: '', email: '' });

  const { name, description, members } = formData;

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const onMemberInputChange = (e) => {
    setMemberInput({ ...memberInput, [e.target.name]: e.target.value });
  };

  const addMember = () => {
    if (memberInput.name.trim()) {
      setFormData({
        ...formData,
        members: [...members, { ...memberInput }]
      });
      setMemberInput({ name: '', email: '' });
    }
  };

  const removeMember = (index) => {
    setFormData({
      ...formData,
      members: members.filter((_, i) => i !== index)
    });
  };

  const onSubmit = async (e) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Please enter a group name');
      return;
    }

    try {
      const response = await groupsAPI.create(formData);
      onGroupCreated(response.data);
    } catch (error) {
      toast.error('Failed to create group');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Create New Group</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Group Name *</label>
            <input
              type="text"
              name="name"
              value={name}
              onChange={onChange}
              required
              placeholder="e.g., Trip to Goa"
            />
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              name="description"
              value={description}
              onChange={onChange}
              placeholder="Optional description"
              rows="3"
            />
          </div>
          
          <div className="form-group">
            <label>Add Members</label>
            <div className="member-input-group">
              <input
                type="text"
                name="name"
                value={memberInput.name}
                onChange={onMemberInputChange}
                placeholder="Member name"
              />
              <input
                type="email"
                name="email"
                value={memberInput.email}
                onChange={onMemberInputChange}
                placeholder="Email (optional)"
              />
              <button type="button" className="btn btn-secondary" onClick={addMember}>
                Add
              </button>
            </div>
          </div>

          {members.length > 0 && (
            <div className="members-list">
              <h4>Members:</h4>
              {members.map((member, index) => (
                <div key={index} className="member-item">
                  <span>{member.name} {member.email && `(${member.email})`}</span>
                  <button 
                    type="button" 
                    className="btn-remove"
                    onClick={() => removeMember(index)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Group
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateGroupModal;
