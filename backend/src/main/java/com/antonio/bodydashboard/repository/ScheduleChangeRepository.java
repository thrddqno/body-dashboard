package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.ScheduleChange;
import jakarta.persistence.LockModeType;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ScheduleChangeRepository extends JpaRepository<ScheduleChange, Long> {

    List<ScheduleChange> findAllByOrderByStartsOnAsc();

    /** Holds the rows until commit, so a merge never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ScheduleChange c order by c.startsOn")
    List<ScheduleChange> findAllLocked();
}
