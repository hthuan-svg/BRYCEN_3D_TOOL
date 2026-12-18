"""Lifetime of a hidden portable server follows all of its browser pages."""
import re
import threading
import time


class AppLifetime:
    def __init__(self, enabled=False, clock=time.monotonic, close_grace=12, stale_after=180, startup_grace=90):
        self.enabled=enabled;self.clock=clock;self.close_grace=close_grace
        self.stale_after=stale_after;self.startup_grace=startup_grace
        self.started=clock();self.empty_since=None;self.pages={};self.busy=0;self.lock=threading.RLock()

    def event(self, page, action):
        if not isinstance(page,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}',page):
            raise ValueError('Phiên trình duyệt không hợp lệ.')
        if action not in ('connect','ping','disconnect'):
            raise ValueError('Thao tác phiên trình duyệt không hợp lệ.')
        with self.lock:
            if action=='disconnect':
                self.pages.pop(page,None)
                if not self.pages and self.empty_since is None:self.empty_since=self.clock()
            elif action=='connect' or page in self.pages:
                self.pages[page]=self.clock();self.empty_since=None
        return {'ok':True,'managed':self.enabled}

    def should_stop(self):
        with self.lock:
            if not self.enabled or self.busy:return False
            now=self.clock()
            # [PHASE:P6] Browser throttling, tab freezing and system sleep are
            # not page closure. Only an explicit disconnect removes a page.
            # Keep stale_after as a compatible constructor argument; a missing
            # heartbeat must never terminate an already connected local tool.
            if self.pages:return False
            if self.empty_since is None:
                if now-self.started<self.startup_grace:return False
                self.empty_since=now
            return now-self.empty_since>=self.close_grace

    def enter(self):
        with self.lock:self.busy+=1

    def leave(self):
        with self.lock:self.busy=max(0,self.busy-1)
