import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Boolean, Integer, Float, Text,
    DateTime, ForeignKey, JSON, Enum as SAEnum
)
from sqlalchemy.orm import relationship
from pgvector.sqlalchemy import Vector
from backend.db.session import Base
from backend.config import settings

def now(): return datetime.now(timezone.utc)
def uid(): return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id            = Column(String, primary_key=True, default=uid)
    email         = Column(String, unique=True, nullable=False, index=True)
    name          = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    role          = Column(String, nullable=False, default="reviewer")  # admin | reviewer
    is_active     = Column(Boolean, default=True)
    created_at    = Column(DateTime(timezone=True), default=now)
    metadata_     = Column("metadata", JSON, default=dict)


class Document(Base):
    __tablename__ = "documents"
    id          = Column(String, primary_key=True, default=uid)
    title       = Column(String, nullable=False)
    file_type   = Column(String, nullable=False)
    trust_tier  = Column(Integer, default=3)
    status      = Column(String, default="approved")
    is_synced   = Column(Boolean, default=True)
    synced_at   = Column(DateTime(timezone=True), nullable=True)
    synced_by   = Column(String, ForeignKey("users.id"), nullable=True)
    created_at  = Column(DateTime(timezone=True), default=now)
    chunks      = relationship("Chunk", back_populates="document", cascade="all, delete-orphan")


class Chunk(Base):
    __tablename__ = "chunks"
    id               = Column(String, primary_key=True, default=uid)
    document_id      = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    text             = Column(Text, nullable=False)
    chunk_index      = Column(Integer, default=0)
    trust_tier       = Column(Integer, default=3)
    embedding        = Column(Vector(settings.embedding_dim), nullable=True)
    document         = relationship("Document", back_populates="chunks")


class KbEntry(Base):
    __tablename__ = "kb_entries"
    id           = Column(String, primary_key=True, default=uid)
    question     = Column(Text, nullable=False)
    answer       = Column(Text, nullable=False)
    source_label = Column(String, default="Manual entry")
    trust_tier   = Column(Integer, default=1)
    is_active    = Column(Boolean, default=True)
    created_by   = Column(String, ForeignKey("users.id"), nullable=True)
    updated_by   = Column(String, ForeignKey("users.id"), nullable=True)
    created_at   = Column(DateTime(timezone=True), default=now)
    updated_at   = Column(DateTime(timezone=True), default=now)
    embedding    = Column(Vector(settings.embedding_dim), nullable=True)


class Questionnaire(Base):
    __tablename__ = "questionnaires"
    id              = Column(String, primary_key=True, default=uid)
    title           = Column(String, nullable=False)
    status          = Column(String, default="not_started")
    assigned_to     = Column(String, ForeignKey("users.id"), nullable=True)
    context_profile = Column(JSON, default=dict)
    created_at      = Column(DateTime(timezone=True), default=now)
    questions       = relationship("Question", back_populates="questionnaire", cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"
    id                = Column(String, primary_key=True, default=uid)
    questionnaire_id  = Column(String, ForeignKey("questionnaires.id", ondelete="CASCADE"), nullable=False)
    question_text     = Column(Text, nullable=False)
    order_index       = Column(Integer, default=0)
    created_at        = Column(DateTime(timezone=True), default=now)
    questionnaire     = relationship("Questionnaire", back_populates="questions")
    answer            = relationship("Answer", back_populates="question", uselist=False, cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"
    id               = Column(String, primary_key=True, default=uid)
    question_id      = Column(String, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, unique=True)
    answer_text      = Column(Text, nullable=True)
    status           = Column(String, default="not_reviewed")
    confidence_tier  = Column(String, nullable=True)
    confidence_score = Column(Float, nullable=True)
    sources          = Column(JSON, default=list)
    locked_by        = Column(String, ForeignKey("users.id"), nullable=True)
    locked_at        = Column(DateTime(timezone=True), nullable=True)
    last_edited_by   = Column(String, ForeignKey("users.id"), nullable=True)
    missing_knowledge = Column(Text, nullable=True)
    version          = Column(Integer, default=1)
    created_at       = Column(DateTime(timezone=True), default=now)
    updated_at       = Column(DateTime(timezone=True), default=now)
    question         = relationship("Question", back_populates="answer")


class KnowledgeGap(Base):
    __tablename__ = "knowledge_gaps"
    id                 = Column(String, primary_key=True, default=uid)
    question_id        = Column(String, ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    question_text      = Column(Text, nullable=False)
    missing_knowledge  = Column(Text, nullable=False)
    questionnaire_id   = Column(String, ForeignKey("questionnaires.id"), nullable=True)
    resolved           = Column(Boolean, default=False)
    created_at         = Column(DateTime(timezone=True), default=now)


class ActivityLog(Base):
    __tablename__ = "activity_log"
    id               = Column(String, primary_key=True, default=uid)
    questionnaire_id = Column(String, ForeignKey("questionnaires.id", ondelete="CASCADE"), nullable=True)
    question_id      = Column(String, nullable=True)
    user_id          = Column(String, ForeignKey("users.id"), nullable=True)
    event_type       = Column(String, nullable=False)
    old_value        = Column(Text, nullable=True)
    new_value        = Column(Text, nullable=True)
    created_at       = Column(DateTime(timezone=True), default=now)
